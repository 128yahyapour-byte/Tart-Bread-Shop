import { createHash } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { isSmsReady, sendSms } from "@/lib/auth/sms";
import { sendWebPushToCustomer } from "@/lib/web-push";

/**
 * یادآوری سبد رهاشده: هر مشتری عضو که اقلام ذخیره‌شده در سبدش دارد و شش ساعت
 * (قابل تنظیم از تنظیمات) از آخرین سفارشش گذشته، یک‌بار یادآوری می‌گیرد —
 * اعلان درون‌سایتی، اعلان فشاری اگر دستگاه ثبت کرده و پیامک اگر کلید تنظیم
 * شده و شماره انصراف نداده باشد. نشانهٔ «آخرین محتوای سبدی که یادآوری رفت» در
 * جدول abandoned_cart_reminders (مهاجرت ۰۰۵۰) ثبت می‌شود؛ تا محتوای سبد عوض
 * نشود هیچ مشتری دوباره یادآوری نمی‌گیرد. خطای ارسال برای یک مشتری مانع
 * بقیه نمی‌شود.
 */

export const CART_REMINDER_SETTINGS_KEY = "cart_reminder";
export const DEFAULT_CART_REMINDER_HOURS = 6;

/** فقط مقادیر معتبر (۱ تا ۷۲ ساعت) پذیرفته می‌شود؛ غیر از آن پیش‌فرض ۶ ساعت. */
export function clampReminderHours(value: unknown): number {
  const hours = Math.floor(Number(value));
  if (!Number.isFinite(hours)) return DEFAULT_CART_REMINDER_HOURS;
  return Math.min(72, Math.max(1, hours));
}

/** خواندن آستانهٔ ساعت از تنظیمات (کلید cart_reminder با مقدار JSON {"hours":6}). */
export async function readReminderHours(supabase: any): Promise<number> {
  try {
    const { data } = await supabase
      .from("settings")
      .select("value")
      .eq("key", CART_REMINDER_SETTINGS_KEY)
      .maybeSingle();
    const value = data?.value as { hours?: unknown } | undefined;
    return clampReminderHours(value?.hours);
  } catch {
    return DEFAULT_CART_REMINDER_HOURS;
  }
}

/** هش پایدار محتوای سبد: جفت‌های «شناسه محصول:تعداد» مرتب‌شده. */
export function cartItemsHash(items: { productId: string; quantity: number }[]): string {
  const sorted = [...items]
    .map((item) => ({ productId: String(item.productId), quantity: Number(item.quantity) }))
    .sort((a, b) => (a.productId < b.productId ? -1 : a.productId > b.productId ? 1 : a.quantity - b.quantity));
  return createHash("sha256")
    .update(JSON.stringify(sorted.map((item) => ({ productId: item.productId, qty: item.quantity }))))
    .digest("hex");
}

export type AbandonedCart = {
  customerId: string;
  items: { productId: string; quantity: number }[];
  itemsHash: string;
  phone: string;
};

/** آستانهٔ زمانی بر حسب ISO؛ مشتری بدون سفارش هم واجد شرایط است. */
function orderThresholdIso(hours: number): string {
  return new Date(Date.now() - hours * 3600000).toISOString();
}

/**
 * انتخاب مشتری‌های واجد شرایط یادآوری: سبد ذخیره‌شده دارد، مسدود نیست، شش
 * ساعت (یا آستانهٔ تنظیم‌شده) سفارشی ثبت نکرده و برای همین محتوای سبد هنوز
 * یادآوری نگرفته است. خطای هر پرس‌وجو به‌شکل پیام فارسی برگردانده می‌شود.
 */
export async function findAbandonedCarts(
  supabase: any,
  hours: number
): Promise<{ carts: AbandonedCart[]; error: string | null }> {
  const thresholdIso = orderThresholdIso(hours);

  const { data: cartRows, error: cartError } = await supabase
    .from("customer_cart_items")
    .select("customer_id, product_id, quantity");
  if (cartError) return { carts: [], error: "خواندن سبد ذخیره‌شده انجام نشد." };
  const rows = (cartRows ?? []) as { customer_id: string; product_id: string; quantity: number }[];
  if (!rows.length) return { carts: [], error: null };

  const itemsByCustomer = new Map<string, { productId: string; quantity: number }[]>();
  for (const row of rows) {
    const list = itemsByCustomer.get(row.customer_id) ?? [];
    list.push({ productId: row.product_id, quantity: row.quantity });
    itemsByCustomer.set(row.customer_id, list);
  }
  const customerIds = [...itemsByCustomer.keys()];

  const { data: customers, error: customersError } = await supabase
    .from("customers")
    .select("id, phone, is_blocked")
    .in("id", customerIds);
  if (customersError) return { carts: [], error: "خواندن مشتری‌ها انجام نشد." };
  const customerById = new Map<string, { phone: string | null; is_blocked: boolean | null }>(
    ((customers ?? []) as any[]).map((customer) => [customer.id, customer])
  );

  // آخرین سفارش هر مشتری (از میان همهٔ سفارش‌های ثبت‌شده)
  const { data: orderRows, error: ordersError } = await supabase
    .from("orders")
    .select("customer_id, created_at")
    .in("customer_id", customerIds)
    .order("created_at", { ascending: false });
  if (ordersError) return { carts: [], error: "خواندن سفارش‌های مشتری‌ها انجام نشد." };
  const lastOrderByCustomer = new Map<string, string>();
  for (const order of (orderRows ?? []) as { customer_id: string; created_at: string }[]) {
    if (!lastOrderByCustomer.has(order.customer_id)) lastOrderByCustomer.set(order.customer_id, order.created_at);
  }

  // آخرین محتوای سبدی که برایش یادآوری رفته، تا ارسال دوباره نشود
  const { data: reminderRows, error: reminderError } = await supabase
    .from("abandoned_cart_reminders")
    .select("customer_id, items_hash")
    .in("customer_id", customerIds);
  if (reminderError) return { carts: [], error: "خواندن یادآوری‌های پیشین انجام نشد." };
  const remindedHashByCustomer = new Map<string, string>(
    ((reminderRows ?? []) as { customer_id: string; items_hash: string }[]).map((row) => [row.customer_id, row.items_hash])
  );

  const carts: AbandonedCart[] = [];
  for (const [customerId, items] of itemsByCustomer) {
    const customer = customerById.get(customerId);
    if (!customer || customer.is_blocked) continue;
    const lastOrderAt = lastOrderByCustomer.get(customerId);
    if (lastOrderAt && lastOrderAt > thresholdIso) continue;
    const itemsHash = cartItemsHash(items);
    if (remindedHashByCustomer.get(customerId) === itemsHash) continue;
    carts.push({ customerId, items, itemsHash, phone: String(customer.phone ?? "").trim() });
  }

  return { carts, error: null };
}

/** شمار سبد رهاشده‌هایی که یادآوری‌شان هنوز نرفته (برای مرکز هشدارهای امروز). */
export async function countAbandonedCartsAwaiting(
  supabase: any,
  hours?: number
): Promise<{ count: number; hours: number }> {
  const threshold = hours ?? (await readReminderHours(supabase));
  const { carts, error } = await findAbandonedCarts(supabase, threshold);
  if (error) throw new Error(error);
  return { count: carts.length, hours: threshold };
}

export type AbandonedCartResult = {
  ok: boolean;
  reminded: number;
  skipped: number;
  message: string;
};

/** اجرای یک دور کامل یادآوری سبد رهاشده (هر ساعت با زمان‌بند داخلی صدا زده می‌شود). */
export async function runAbandonedCartReminders(): Promise<AbandonedCartResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return { ok: false, reminded: 0, skipped: 0, message: "پایگاه‌داده متصل نیست." };
  }

  const hours = await readReminderHours(supabase);
  const { carts, error } = await findAbandonedCarts(supabase, hours);
  if (error) return { ok: false, reminded: 0, skipped: 0, message: error };
  if (!carts.length) {
    return { ok: true, reminded: 0, skipped: 0, message: "سبد رهاشده‌ای برای یادآوری نیست." };
  }

  const siteUrl = env.siteUrl.replace(/\/$/, "");
  let reminded = 0;
  let skipped = 0;

  for (const cart of carts) {
    try {
      const title = "سبد خریدتان منتظر شماست";
      const body = `${cart.items.length} قلم نان در سبد خرید شما ذخیره شده است؛ سفارش‌تان را همین حالا کامل کنید.`;
      const link = "/cart";

      // اعلان درون‌سایتی (خطای آن مانع بقیهٔ راه‌های اطلاع‌رسانی و ثبت نشانه نیست)
      try {
        await supabase.from("notifications").insert({
          user_type: "customer",
          user_id: cart.customerId,
          type: "cart_reminder",
          title,
          body,
          link,
          priority: "normal"
        });
      } catch {
        /* اعلان درون‌سایتی اختیاری است */
      }

      // اعلان فشاری برای دستگاه‌های ثبت‌شده؛ خطایش مسیر را متوقف نمی‌کند.
      try {
        await sendWebPushToCustomer(cart.customerId, {
          title,
          body,
          link,
          tag: `cart-reminder-${cart.customerId}`
        });
      } catch {
        /* اعلان فشاری اختیاری است */
      }

      // پیامک فقط وقتی کلید تنظیم شده باشد؛ انصرافِ «۱۱» درون sendSms خودش بررسی می‌شود.
      if (cart.phone && (await isSmsReady())) {
        try {
          await sendSms(
            cart.phone,
            `سبد خرید شما با ${cart.items.length} نان منتظر است؛ سفارش‌تان را کامل کنید: ${siteUrl}/cart`,
            "manual"
          );
        } catch {
          /* پیامک ناموفق اثری بر بقیهٔ مراحل ندارد */
        }
      }

      // ثبت نشانهٔ «برای همین محتوا یادآوری رفته» — روی جنگیدنِ هم‌زمان، هر دو
      // فرستاده می‌شوند ولی ردیف یکی می‌ماند و دور بعد ارسال دوباره نمی‌شود.
      const { error: upsertError } = await supabase
        .from("abandoned_cart_reminders")
        .upsert(
          {
            customer_id: cart.customerId,
            items_hash: cart.itemsHash,
            item_count: cart.items.length,
            reminded_at: new Date().toISOString()
          },
          { onConflict: "customer_id" }
        );
      if (upsertError) throw new Error("ثبت نشانهٔ یادآوری انجام نشد.");

      reminded += 1;
    } catch {
      // خطای یک مشتری هرگز بقیهٔ مشتری‌ها را متوقف نمی‌کند.
      skipped += 1;
    }
  }

  return {
    ok: true,
    reminded,
    skipped,
    message: `یادآوری سبد رهاشده: ${reminded} فرستاده شد و ${skipped} رد شد.`
  };
}
