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

/** پیامک فارسی برای هر تغییر وضعیت (نیازمند پیکربندی فراپیامک؛ بدون پیکربندی فقط در sms_log می‌نشیند) */
export function orderStatusMessage(orderNumber: string, status: string): string {
  const messages: Record<string, string> = {
    new: `سفارش ${orderNumber} ثبت شد؛ به‌زودی تأیید می‌شود.`,
    confirmed: `سفارش ${orderNumber} تأیید شد.`,
    baking: `نان سفارش ${orderNumber} در حال پخت است.`,
    ready: `سفارش ${orderNumber} آمادهٔ تحویل است.`,
    out_for_delivery: `سفارش ${orderNumber} در مسیر ارسال است.`,
    delivered: `سفارش ${orderNumber} تحویل شد؛ سپاس از خرید شما.`,
    cancelled: `سفارش ${orderNumber} لغو شد.`,
    returned: `سفارش ${orderNumber} مرجوع شد.`
  };
  return messages[status] ?? `وضعیت سفارش ${orderNumber} به‌روزرسانی شد.`;
}

/** برگرداندن خطای پایگاه‌دادهٔ ثبت سفارش به پیام فارسی روشن (مشترک بین فروشگاه و سفارش تلفنی) */
export function checkoutMessage(error: string): string {
  if (error.includes("checkout:empty_cart")) return "سبد خرید خالی است.";
  if (error.includes("checkout:duplicate_products")) return "سبد خرید نامعتبر است؛ صفحه را تازه کنید.";
  if (error.includes("checkout:invalid_delivery")) return "روش تحویل معتبر نیست.";
  if (error.includes("checkout:payment_unavailable")) return "روش پرداخت در دسترس نیست؛ روش دیگری انتخاب کنید.";
  if (error.includes("checkout:zone_required")) return "محدودهٔ ارسال را انتخاب کنید.";
  if (error.includes("checkout:zone_unavailable")) return "این محدودهٔ ارسال دیگر فعال نیست؛ محدودهٔ دیگری انتخاب کنید.";
  if (error.includes("checkout:cod_unavailable")) return "پرداخت در محل برای این محدوده فعال نیست؛ کارت‌به‌کارت یا پرداخت آنلاین را انتخاب کنید.";
  if (error.includes("checkout:idempotency_conflict")) return "روش پرداخت، محدوده یا زمان تحویل این سفارش تغییر کرده است؛ صفحهٔ تسویه را تازه کنید.";
  if (error.includes("checkout:terms_required")) return "پذیرش شرایط سفارش لازم است.";
  if (error.includes("checkout:invalid_slot")) return "بازهٔ تحویل معتبر نیست؛ دوباره انتخاب کنید.";
  if (error.includes("checkout:blackout")) return "این روز یا بازه برای روش تحویل انتخاب‌شده بسته شده است؛ زمان دیگری را انتخاب کنید.";
  if (error.includes("checkout:slot_unavailable")) return "این بازه برای روز و روش تحویل انتخاب‌شده فعال نیست؛ بازهٔ دیگری برگزینید.";
  if (error.includes("checkout:slot_full")) return "ظرفیت این بازه تکمیل شد؛ بازهٔ دیگری انتخاب کنید.";
  if (error.includes("checkout:invalid_date")) return "روز تحویل گذشته یا معتبر نیست؛ روز دیگری انتخاب کنید.";
  if (error.includes("checkout:address_required")) return "نشانی کامل تحویل را وارد کنید.";
  if (error.includes("checkout:invalid_contact")) return "نام یا شمارهٔ موبایل معتبر نیست.";
  if (error.includes("checkout:product_unavailable")) return "یکی از محصولات سبد دیگر موجود نیست؛ سبد را به‌روز کنید.";
  if (error.includes("checkout:product_not_today")) return "یکی از محصولات امروز پخت نمی‌شود.";
  if (error.includes("checkout:price_unavailable")) return "قیمت یکی از محصولات ثبت نشده است؛ آن را از سبد حذف کنید.";
  if (error.includes("checkout:invalid_quantity")) return "تعداد یکی از محصولات معتبر نیست.";
  if (error.includes("checkout:quantity_limit")) return "تعداد یکی از محصولات از حد مجاز خارج است.";
  if (error.includes("checkout:stock_unavailable")) return "موجودی یکی از محصولات تمام شده است؛ سبد را به‌روز کنید.";
  if (error.includes("checkout:customer_unavailable")) return "حساب مشتری در دسترس نیست؛ دوباره وارد شوید.";
  if (error.includes("checkout:discount_invalid")) return "این کد تخفیف شناخته نشد یا غیرفعال است.";
  if (error.includes("checkout:discount_not_started")) return "این کد تخفیف هنوز فعال نشده است.";
  if (error.includes("checkout:discount_expired")) return "این کد تخفیف منقضی شده است.";
  if (error.includes("checkout:discount_limit")) return "ظرفیت استفاده از این کد تخفیف پر شده است.";
  if (error.includes("checkout:discount_minimum")) return "جمع سفارش به حداقل مبلغ لازم برای این کد نرسیده است.";
  if (error.includes("checkout:discount_vip_only")) return "این کد فقط برای مشتریان ویژه است.";
  if (error.includes("checkout:discount_first_order")) return "این کد فقط برای اولین سفارش است.";
  if (error.includes("checkout:discount_new_customer")) return "این کد فقط برای مشتریان جدید است.";
  if (error.includes("checkout:discount_customer_limit")) return "قبلاً از این کد استفاده کرده‌اید.";
  if (error.includes("checkout:discount_products")) return "این کد فقط برای محصولات خاصی اعتبار دارد.";
  if (error.includes("checkout:discount_points_combine")) return "این کد تخفیف با امتیاز وفاداری قابل جمع نیست.";
  if (error.includes("checkout:discount_referral_combine")) return "این کد تخفیف با کد معرف قابل جمع نیست.";
  if (error.includes("checkout:discount_best_only")) return "فقط بهترین کد تخفیف اعمال می‌شود؛ کد دیگری تخفیف بیشتری دارد.";
  if (error.includes("checkout:discount_delivery_only")) return "این کد فقط برای سفارش‌های با ارسال پیک است؛ روش تحویل را تغییر دهید یا کد را بردارید.";
  if (error.includes("checkout:discount_bogo_not_met")) return "تعداد نان‌های این کد برای «بخر و ببر» کافی نیست؛ تعداد را بیشتر کنید.";
  if (error.includes("checkout:discount_tier_not_met")) return "تعداد یکی از نان‌ها به پلهٔ تخفیف این کد نرسیده است؛ تعداد را بیشتر کنید.";
  if (error.includes("checkout:points_login_required")) return "برای مصرف امتیاز باید وارد حساب خود شوید.";
  if (error.includes("checkout:points_insufficient")) return "موجودی امتیاز برای این سفارش کافی نیست؛ مقدار را به‌روز کنید.";
  if (error.includes("checkout:points_ineligible")) return "تعداد امتیاز از مبلغ قابل‌تخفیف سفارش بیشتر است.";
  if (error.includes("checkout:points_invalid")) return "تعداد امتیاز معتبر نیست.";
  if (error.includes("checkout:wallet_login_required")) return "برای مصرف کیف پول باید وارد حساب خود شوید.";
  if (error.includes("checkout:wallet_insufficient")) return "موجودی کیف پول برای این مبلغ کافی نیست؛ مقدار را کمتر کنید تا بقیه با روش پرداخت معمول تکمیل شود.";
  if (error.includes("checkout:wallet_ineligible")) return "مبلغ کیف پول انتخابی از مبلغ باقی‌ماندهٔ سفارش بیشتر است.";
  if (error.includes("checkout:wallet_invalid")) return "مبلغ کیف پول معتبر نیست.";
  if (error.includes("checkout:referral_invalid")) return "کد معرف شناخته نشد یا معتبر نیست.";
  if (error.includes("checkout:referral_self")) return "نمی‌توانید از کد معرف خودتان استفاده کنید.";
  if (error.includes("checkout:referral_first_order")) return "کد معرف فقط برای مشتریان جدید و اولین سفارش قابل استفاده است.";
  if (error.includes("checkout:referral_used")) return "کد معرف قبلاً برای اولین سفارش این حساب استفاده شده است.";
  if (error.includes("checkout:referral_locked")) return "کد معرف شما قبلاً ثبت شده است و قابل تغییر نیست.";
  if (error.includes("checkout:courier_unavailable")) return "ارسال با پیک فعلاً در دسترس نیست؛ تحویل حضوری را انتخاب کنید.";
  if (error.includes("checkout:gift_name")) return "نام گیرندهٔ هدیه را کامل وارد کنید.";
  if (error.includes("checkout:gift_phone")) return "شمارهٔ موبایل گیرندهٔ هدیه معتبر نیست.";
  if (error.includes("checkout:gift_message")) return "پیام روی کارت هدیه بیش از حد مجاز است.";
  if (error.includes("checkout:gift_not_allowed")) return "سفارش هدیه برای خرید عمده فعال نیست.";
  if (error.includes("checkout:gift_unavailable")) return "ثبت اطلاعات هدیه انجام نشد؛ سفارش بدون هدیه ثبت شده است و می‌توانید با مجتمع تماس بگیرید.";
  if (error.includes("checkout:wholesale_required")) return "این روش پرداخت فقط برای خریدار عمدهٔ فعال است؛ با مجتمع تماس بگیرید.";
  if (error.includes("checkout:wholesale_terms_inactive")) return "شرایط خرید عمده برای حساب شما فعال نیست؛ با مجتمع تماس بگیرید.";
  if (error.includes("checkout:wholesale_method_unavailable")) return "این روش پرداخت در شرایط حساب عمدهٔ شما فعال نیست؛ روش دیگری انتخاب کنید.";
  if (error.includes("checkout:wholesale_credit_disabled")) return "پرداخت اعتباری برای حساب عمدهٔ شما فعال نیست یا سقف اعتبار تعیین نشده است.";
  if (error.includes("checkout:wholesale_overdue")) return "فاکتور سررسیدگذشته دارید؛ ابتدا آن را از صورت‌حساب عمده تسویه کنید یا روش دیگری برگزینید.";
  if (error.includes("checkout:wholesale_credit_limit")) return "سقف اعتبار حساب عمدهٔ شما برای این سفارش کافی نیست؛ بخشی را تسویه کنید یا روش دیگری برگزینید.";
  return "ثبت سفارش انجام نشد؛ دوباره تلاش کنید.";
}

/** نشانی عمومی سایت بدون اسلش پایانی برای پیوندهای داخل پیامک */
function siteBase(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir").replace(/\/$/, "");
}

/** پیامک ثبت سفارش با روش تحویل، زمان انتخابی و پیوند پیگیری */
export function orderPlacedSmsMessage(orderNumber: string, deliveryMethod: string, whenText: string): string {
  const method = deliveryMethod === "courier" ? "ارسال با پیک" : "تحویل حضوری از مجتمع";
  return `سفارش ${orderNumber} ثبت شد.\n${method} — ${whenText}\nپیگیری: ${siteBase()}/orders/${orderNumber}`;
}

/** پیامک تأیید پرداخت سفارش */
export function paymentConfirmedSmsMessage(orderNumber: string): string {
  return `پرداخت سفارش ${orderNumber} تأیید شد. سپاس از خرید شما.`;
}

/** پیامک ناموفق‌بودن پرداخت آنلاین با پیوند تلاش دوباره */
export function paymentFailedSmsMessage(orderNumber: string): string {
  return `پرداخت آنلاین سفارش ${orderNumber} ناموفق بود؛ برای تلاش دوباره به صفحهٔ پیگیری بروید: ${siteBase()}/orders/${orderNumber}`;
}

/** پیامک دریافت رسید کارت‌به‌کارت/حواله و قرار گرفتن در صف بررسی */
export function receiptReceivedSmsMessage(orderNumber: string): string {
  return `رسید پرداخت سفارش ${orderNumber} دریافت شد و پس از بررسی مدیر نتیجه اعلام می‌شود.`;
}

/** پیامک رد رسید با دلیل کوتاه و پیوند بارگذاری رسید تازه */
export function receiptRejectedSmsMessage(orderNumber: string, note: string): string {
  const reason = note.trim().slice(0, 80);
  return `رسید پرداخت سفارش ${orderNumber} پذیرفته نشد${reason ? `: ${reason}` : ""}؛ لطفاً رسید تازه بارگذاری کنید: ${siteBase()}/orders/${orderNumber}`;
}

/** پیامک تأیید تغییر روز و بازهٔ تحویل */
export function deliveryRescheduledSmsMessage(orderNumber: string, whenText: string): string {
  return `زمان تحویل سفارش ${orderNumber} به ${whenText} تغییر کرد.`;
}

/** پیامک انجام بازگشت وجه */
export function refundedSmsMessage(orderNumber: string): string {
  return `بازگشت وجه سفارش ${orderNumber} انجام شد.`;
}

/** پیامک گیرندهٔ هدیه: کد پیگیری و پیوند صفحهٔ پیگیری برای دنبال‌کردن وضعیت */
export function giftRecipientSmsMessage(orderNumber: string, trackingCode: string, siteUrl: string): string {
  return `هدیه‌ای برای شما ثبت شد! کد پیگیری هدیه: ${trackingCode}\n${siteUrl}/orders/${orderNumber}?gift=${trackingCode}`;
}

/** پیام خطای تغییر زمان تحویل سفارش توسط مشتری پیش از شروع پخت */
export function rescheduleMessage(error: string): string {
  if (error.includes("reschedule:not_found")) return "سفارش پیدا نشد.";
  if (error.includes("reschedule:status")) return "زمان تحویل فقط تا پیش از شروع پخت قابل تغییر است.";
  if (error.includes("reschedule:invalid_delivery")) return "روش تحویل این سفارش مشخص نیست؛ با مجتمع تماس بگیرید.";
  if (error.includes("reschedule:invalid_slot")) return "بازهٔ تحویل معتبر نیست؛ دوباره انتخاب کنید.";
  if (error.includes("reschedule:invalid_date")) return "روز تحویل باید امروز یا بعد از آن باشد.";
  if (error.includes("reschedule:blackout")) return "این روز برای روش تحویل انتخاب‌شده بسته شده است؛ روز دیگری را انتخاب کنید.";
  if (error.includes("reschedule:slot_unavailable")) return "برای این روز و روش تحویل، هنوز ظرفیتی تعریف نشده است؛ روز دیگری را انتخاب کنید.";
  if (error.includes("reschedule:slot_full")) return "ظرفیت این بازه پر شده است؛ بازهٔ دیگری انتخاب کنید.";
  if (error.includes("checkout:blackout")) return "این روز برای روش تحویل انتخاب‌شده بسته شده است؛ روز دیگری را انتخاب کنید.";
  return "تغییر زمان تحویل انجام نشد؛ دوباره تلاش کنید.";
}

/** پیام خطای لغو سفارش توسط مشتری پیش از شروع پخت */
export function cancelMessage(error: string): string {
  if (error.includes("cancel:not_found")) return "سفارش پیدا نشد.";
  if (error.includes("cancel:not_owner")) return "این سفارش به حساب شما تعلق ندارد.";
  if (error.includes("cancel:status")) return "سفارش فقط تا پیش از شروع پخت قابل لغو است؛ برای لغو با مجتمع تماس بگیرید: ۰۵۱-۵۵۲۵۳۵۱۰";
  return "لغو سفارش انجام نشد؛ دوباره تلاش کنید.";
}

/** پیامک اطلاع لغو سفارش توسط مشتری؛ بازگشت وجه به کیف پول هم ذکر می‌شود */
export function orderCancelledSmsMessage(orderNumber: string, refunded: boolean, siteUrl: string): string {
  const refundLine = refunded ? "\nاگر مبلغی پرداخت کرده بودید، به کیف پول حساب شما بازگشت." : "";
  return `سفارش ${orderNumber} لغو شد.${refundLine}\n${siteUrl}/orders/${orderNumber}`;
}
