import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { sendSms, isSmsReady } from "@/lib/auth/sms";
import { sendWebPushToCustomer } from "@/lib/web-push";
import { tehranDateNDaysAgo } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

const methodLabels: Record<string, string> = {
  pickup: "دریافت حضوری از مجتمع",
  courier: "ارسال با پیک"
};

/**
 * یادآوری سفارش‌های فردای تهران: برای هر سفارش تحویل‌نشده (به‌جز لغوشده و
 * برگشتی و یادآوری‌گرفته) یک اعلان درون‌برنامه‌ای، اعلان فشاری در صورت اشتراک
 * و پیامک در صورت پیکربندی فراپیامک فرستاده می‌شود. خطای هر ارسال مانع بقیه
 * نیست و هر سفارش با ستون reminder_sent_at فقط یک‌بار یادآوری می‌گیرد.
 */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const tomorrow = tehranDateNDaysAgo(-1);
  const tomorrowLabel = formatJalali(`${tomorrow}T12:00:00+03:30`, true);
  const siteUrl = env.siteUrl.replace(/\/$/, "");

  const { data: orders, error } = await supabase
    .from("orders")
    .select("id, order_number, customer_name, customer_id, customer_phone, delivery_method, delivery_time_slot, delivery_date")
    .eq("delivery_date", tomorrow)
    .not("status", "in", "(cancelled,returned)")
    .is("reminder_sent_at", null)
    .limit(300);
  if (error) return NextResponse.json({ ok: false, message: "خواندن سفارش‌های فردا انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });

  const rows = orders ?? [];
  if (rows.length === 0) {
    return NextResponse.json({
      ok: true,
      message: `سفارش بدون یادآوری برای ${tomorrowLabel} نیست.`,
      total: 0,
      reminded: 0,
      missed: 0,
      tomorrow: tomorrowLabel
    });
  }

  const smsReady = await isSmsReady();
  let reminded = 0;
  let missed = 0;

  for (const order of rows) {
    const orderNumber = String(order.order_number ?? "");
    const slot = String(order.delivery_time_slot ?? "");
    const method = methodLabels[String(order.delivery_method ?? "")] ?? "تحویل";
    const title = `یادآوری تحویل سفارش ${orderNumber}`;
    const body = `سفارش ${orderNumber} فردا (${tomorrowLabel}) تحویل می‌شود — ${slot}، ${method}.`;
    const link = `/orders/${orderNumber}`;
    let delivered = false;

    if (order.customer_id) {
      try {
        const { error: noticeError } = await supabase.from("notifications").insert({
          user_type: "customer",
          user_id: order.customer_id,
          type: "order_reminder",
          title,
          body,
          link,
          priority: "normal"
        });
        if (!noticeError) delivered = true;
      } catch {
        /* اعلان درون‌برنامه‌ای نباید بقیهٔ راه‌ها را متوقف کند */
      }
      try {
        const push = await sendWebPushToCustomer(
          order.customer_id,
          { title, body, link, tag: `reminder-${orderNumber}` },
          supabase
        );
        if (push.sent > 0) delivered = true;
      } catch {
        /* خطای فشاری نباید بقیهٔ راه‌ها را متوقف کند */
      }
    }

    const phone = order.customer_phone ? String(order.customer_phone).trim() : "";
    if (smsReady && phone) {
      try {
        const sms = await sendSms(
          phone,
          `یادآوری: سفارش ${orderNumber} فردا (${tomorrowLabel}) تحویل می‌شود — ${slot}، ${method}. پیگیری: ${siteUrl}/orders/${orderNumber}`,
          "order_status"
        );
        if (sms.sent) delivered = true;
      } catch {
        /* خطای پیامک نباید بقیهٔ سفارش‌ها را متوقف کند */
      }
    }

    if (delivered) {
      const { error: updateError } = await supabase
        .from("orders")
        .update({ reminder_sent_at: new Date().toISOString() })
        .eq("id", order.id)
        .is("reminder_sent_at", null);
      if (!updateError) reminded += 1;
      else missed += 1;
    } else {
      /* هیچ راهی موفق نشد؛ ستون خالی می‌ماند تا دوباره تلاش شود */
      missed += 1;
    }
  }

  await logAdminAction(
    guard.admin.id,
    "order_reminders",
    "order",
    null,
    null,
    { delivery_date: tomorrow, total: rows.length, reminded, missed },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    message: `یادآوری برای ${tomorrowLabel} فرستاده شد؛ یادآوری‌شده: ${reminded}، جامانده: ${missed}.`,
    total: rows.length,
    reminded,
    missed,
    tomorrow: tomorrowLabel
  });
}
