import { getSupabaseAdmin } from "@/lib/supabase/server";
import { toJalali } from "@/lib/jalali";

/** شماره سفارش: NT-<سال جلالی>-<شماره ۴ رقمی> با تلاش مجدد روی تداخل */
export async function generateOrderNumber(): Promise<string> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error("پایگاه‌داده متصل نیست.");
  const { jy } = toJalali(new Date());
  const prefix = `NT-${jy}-`;
  const { count } = await supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .like("order_number", `${prefix}%`);
  const base = (count ?? 0) + 1;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = `${prefix}${String(base + attempt).padStart(4, "0")}`;
    const { data } = await supabase.from("orders").select("id").eq("order_number", candidate).maybeSingle();
    if (!data) return candidate;
  }
  return `${prefix}${Date.now().toString().slice(-4)}`;
}

/** پیامک فارسی برای هر تغییر وضعیت (نیازمند کلید کاوه‌نگار؛ بدون کلید فقط در sms_log می‌نشیند) */
export function orderStatusMessage(orderNumber: string, status: string): string {
  const messages: Record<string, string> = {
    new: `سفارش ${orderNumber} در مجتمع نان تارت ثبت شد؛ به‌زودی تأیید می‌شود.`,
    confirmed: `سفارش ${orderNumber} شما تأیید شد.`,
    baking: `نان سفارش ${orderNumber} در حال پخت است.`,
    ready: `سفارش ${orderNumber} شما آمادهٔ تحویل است.`,
    out_for_delivery: `سفارش ${orderNumber} در مسیر ارسال است.`,
    delivered: `سفارش ${orderNumber} تحویل شد. سپاس از خرید شما.`,
    cancelled: `سفارش ${orderNumber} لغو شد. برای اطلاعات بیشتر با ۰۵۱-۵۵۲۵۳۵۱۰ تماس بگیرید.`,
    returned: `سفارش ${orderNumber} مرجوع شد.`
  };
  return messages[status] ?? `وضعیت سفارش ${orderNumber} به‌روزرسانی شد.`;
}
