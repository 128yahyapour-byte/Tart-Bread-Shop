import type { DbClient } from "@/lib/db-client";
import {
  dayEndISO,
  dayStartISO,
  dailyStockRemaining,
  dailyStockUsedToday,
  tehranDateNDaysAgo,
  tehranToday
} from "@/lib/admin/tehran";
import { faNumber } from "@/lib/money";
import { getSmsConfig, getSmsCredit, getSmsPanelSettings, SMS_CREDIT_THRESHOLD, DEFAULT_COST_PER_SMS } from "@/lib/auth/sms";
import { countAbandonedCartsAwaiting } from "@/lib/abandoned-cart";

/**
 * مرکز هشدارهای امروز مدیر: همهٔ شمارش‌ها روی سرور از داده‌های موجود
 * (سفارش‌ها، محصولات، کنترل کیفیت، صندوق روز، اشتراک و «خبرم کن») محاسبه
 * می‌شوند و هیچ جدول تازه‌ای ساخته نمی‌شود.
 */

export type AdminAlertRow = {
  key: string;
  title: string;
  detail: string;
  count: number;
  href: string;
};

export type AdminAlertsData = {
  today: string;
  rows: AdminAlertRow[];
  errors: string[];
};

export async function loadAdminAlerts(supabase: DbClient, today = tehranToday()): Promise<AdminAlertsData> {
  const yesterday = tehranDateNDaysAgo(1);
  const errors: string[] = [];
  const addError = (value: string | null | undefined) => {
    if (value && !errors.includes(value)) errors.push(value);
  };

  const [
    newOrdersRes,
    pendingReceiptsRes,
    productsRes,
    checksRes,
    draftsRes,
    waitTotalRes,
    waitPendingRes,
    yesterdayOrdersRes,
    closeRes,
    failedDeliveriesRes
  ] = await Promise.all([
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("status", "new"),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("payment_method", ["card_to_card", "bank_transfer"])
      .eq("receipt_status", "pending"),
    supabase
      .from("products")
      .select("id, daily_stock, daily_stock_used, daily_stock_date")
      .eq("is_active", true),
    supabase
      .from("bread_quality_checks")
      .select("product_id, bake_score, salt_score, texture_score, weight_score")
      .eq("check_date", today),
    supabase
      .from("bread_subscription_drafts")
      .select("id", { count: "exact", head: true })
      .eq("delivery_date", today)
      .eq("status", "pending"),
    supabase
      .from("product_wait_requests")
      .select("id", { count: "exact", head: true })
      .eq("wait_date", today),
    supabase
      .from("product_wait_requests")
      .select("id", { count: "exact", head: true })
      .eq("wait_date", today)
      .is("notified_at", null),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .gte("created_at", dayStartISO(yesterday))
      .lte("created_at", dayEndISO(yesterday))
      .not("status", "in", "(cancelled,returned)"),
    supabase
      .from("daily_cash_closes")
      .select("id, closed_at, reopened_at")
      .eq("close_date", yesterday)
      .maybeSingle(),
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .not("delivery_failed_at", "is", null)
      .in("status", ["ready", "confirmed", "baking", "out_for_delivery"])
  ]);

  if (newOrdersRes.error) addError("خواندن سفارش‌های در انتظار تأیید انجام نشد؛ دوباره تلاش کنید.");
  if (pendingReceiptsRes.error) addError("خواندن رسیدهای کارت‌به‌کارت در انتظار انجام نشد؛ دوباره تلاش کنید.");
  if (productsRes.error || checksRes.error) {
    addError("خواندن محصول‌های فعال یا کنترل‌های کیفیت امروز انجام نشد؛ دوباره تلاش کنید.");
  }
  if (draftsRes.error) addError("خواندن پیش‌نویس‌های اشتراک امروز انجام نشد؛ دوباره تلاش کنید.");
  if (waitTotalRes.error || waitPendingRes.error) {
    addError("خواندن درخواست‌های «خبرم کن» امروز انجام نشد؛ دوباره تلاش کنید.");
  }
  if (yesterdayOrdersRes.error || closeRes.error) {
    addError("خواندن وضعیت صندوق روز گذشته انجام نشد؛ دوباره تلاش کنید.");
  }

  const rows: AdminAlertRow[] = [];

  if (!newOrdersRes.error) {
    rows.push({
      key: "new_orders",
      title: "سفارش‌های در انتظار تأیید",
      detail: "سفارش‌هایی که هنوز تأیید نشده‌اند.",
      count: newOrdersRes.count ?? 0,
      href: "/admin/orders?status=new"
    });
  }

  if (!pendingReceiptsRes.error) {
    rows.push({
      key: "card_receipts",
      title: "رسیدهای کارت‌به‌کارت در انتظار بررسی",
      detail: "رسید پرداخت این سفارش‌ها باید تأیید یا رد شود.",
      count: pendingReceiptsRes.count ?? 0,
      href: "/admin/orders"
    });
  }

  if (!productsRes.error && !checksRes.error) {
    const products = (productsRes.data ?? []) as {
      id: string;
      daily_stock: number | null;
      daily_stock_used: number | null;
      daily_stock_date: string | null;
    }[];
    const checks = (checksRes.data ?? []) as {
      product_id: string;
      bake_score: number;
      salt_score: number;
      texture_score: number;
      weight_score: number;
    }[];

    const checkedIds = new Set(checks.map((check) => check.product_id));
    const missingCount = products.filter((product) => !checkedIds.has(product.id)).length;
    rows.push({
      key: "quality_missing",
      title: "محصول‌های فعال بدون کنترل کیفیت امروز",
      detail: `${faNumber(missingCount)} نان از ${faNumber(products.length)} نان فعال هنوز کنترل امروز را ندارد.`,
      count: missingCount,
      href: "/admin/quality"
    });

    const lowChecks = checks.filter((check) => {
      const scores = [check.bake_score, check.salt_score, check.texture_score, check.weight_score].map(Number);
      const average = scores.reduce((sum, score) => sum + score, 0) / 4;
      return average <= 2 || scores.some((score) => score === 1);
    });
    rows.push({
      key: "quality_low",
      title: "کنترل‌های کیفیت پایین امروز",
      detail: "میانگین ۲ یا کمتر یا امتیاز ۱ در یکی از معیارها.",
      count: lowChecks.length,
      href: "/admin/quality"
    });

    const lowStock = products.filter((product) => {
      const planned = Number(product.daily_stock) || 0;
      if (planned <= 0) return false;
      const used = dailyStockUsedToday(product, today);
      const remaining = dailyStockRemaining(product.daily_stock, used);
      return remaining >= 0 && remaining <= 5;
    });
    rows.push({
      key: "low_stock",
      title: "محصول‌های کم‌موجود یا نزدیک به تمام‌شدن",
      detail: "موجودی باقی‌ماندهٔ امروز ۵ عدد یا کمتر است.",
      count: lowStock.length,
      href: "/admin/inventory"
    });
  }

  if (!draftsRes.error) {
    rows.push({
      key: "subscription_drafts",
      title: "پیش‌نویس‌های تأییدنشدهٔ اشتراک امروز",
      detail: "مشتری هنوز سفارش امروز اشتراک را تأیید یا رد نکرده است.",
      count: draftsRes.count ?? 0,
      href: "/admin/subscriptions"
    });
  }

  if (!waitTotalRes.error && !waitPendingRes.error) {
    const waitTotal = waitTotalRes.count ?? 0;
    const waitPending = waitPendingRes.count ?? 0;
    rows.push({
      key: "wait_requests",
      title: "درخواست‌های «خبرم کن» امروز",
      detail: waitTotal > waitPending
        ? `${faNumber(waitPending)} در انتظار و ${faNumber(waitTotal - waitPending)} اطلاع‌رسانی‌شده امروز.`
        : "مشتریان منتظر موجودشدن نان امروز.",
      count: waitPending,
      href: "/admin/inventory"
    });
  }

  /* سبدهای رهاشده در انتظار یادآوری: سبد ذخیره‌شده دارد و آستانهٔ ساعت از آخرین
     سفارشش گذشته، ولی هنوز یادآوری نگرفته است (محتوای سبد هم عوض نشده). */
  try {
    const abandoned = await countAbandonedCartsAwaiting(supabase);
    rows.push({
      key: "abandoned_carts",
      title: "سبدهای رهاشده در انتظار یادآوری",
      detail:
        abandoned.count > 0
          ? `${faNumber(abandoned.count)} مشتری سبد ذخیره‌شده دارد و ${faNumber(abandoned.hours)} ساعت سفارشی ثبت نکرده؛ یادآوری خودکار ساعتی می‌فرستد.`
          : "سبد رهاشده‌ای در انتظار یادآوری نیست.",
      count: abandoned.count,
      href: "/admin/customers"
    });
  } catch (error) {
    addError(error instanceof Error ? error.message : "خواندن سبدهای رهاشده انجام نشد؛ دوباره تلاش کنید.");
  }

  if (!yesterdayOrdersRes.error && !closeRes.error) {
    const yesterdayOrders = yesterdayOrdersRes.count ?? 0;
    const close = closeRes.data as { closed_at?: string; reopened_at?: string | null } | null;
    const unclosed = Boolean(close && close.reopened_at);
    const hasOpenClose = Boolean(close && close.closed_at && !close.reopened_at);
    if (yesterdayOrders > 0 && (unclosed || !hasOpenClose)) {
      rows.push({
        key: "cash_yesterday",
        title: "صندوق روز گذشته که بسته نشده است",
        detail: "حساب صندوق دیروز هنوز بسته نشده؛ پایان روز را ثبت کنید.",
        count: 1,
        href: "/admin/cash-drawer"
      });
    }
  }

  if (!failedDeliveriesRes.error && (failedDeliveriesRes.count ?? 0) > 0) {
    rows.push({
      key: "courier_failed_deliveries",
      title: "تحویل ناموفق پیک در انتظار پیگیری",
      detail: "سفارش‌هایی که پیک نتوانسته تحویل دهد و به وضعیت آماده برگشته‌اند.",
      count: failedDeliveriesRes.count ?? 0,
      href: "/admin/orders?status=ready"
    });
  }

  /* اعتبار و اتصال پیامک فراپیامک: کمتر از ۱۰۰۰ پیامک یا قطع اتصال هشدار داده می‌شود */
  try {
    const smsConfig = await getSmsConfig();
    if (smsConfig.username && smsConfig.password && smsConfig.sender) {
      const credit = await getSmsCredit(smsConfig);
      if (!credit.ok) {
        rows.push({
          key: "sms_connection",
          title: "اتصال به فراپیامک برقرار نیست",
          detail: credit.message,
          count: 1,
          href: "/admin/sms"
        });
      } else {
        const panel = await getSmsPanelSettings();
        const cost = panel.costPerSms > 0 ? panel.costPerSms : DEFAULT_COST_PER_SMS;
        const estimated = Math.floor((credit.credit ?? 0) / cost);
        if (estimated < SMS_CREDIT_THRESHOLD) {
          rows.push({
            key: "sms_credit",
            title: "اعتبار پیامک کم است",
            detail: `حدود ${faNumber(estimated)} پیامک باقی مانده است؛ آستانهٔ هشدار ${faNumber(SMS_CREDIT_THRESHOLD)} پیامک. پنل فراپیامک را شارژ کنید.`,
            /* این یک هشدار است، نه شمار پیامک‌های باقی‌مانده؛ عدد اعتبار نباید به شمار اعلان‌های پنل اضافه شود */
            count: 1,
            href: "/admin/sms"
          });
        }
      }
    }
  } catch {
    addError("استعلام اعتبار یا اتصال پیامک انجام نشد؛ دوباره تلاش کنید.");
  }

  return { today, rows, errors };
}
