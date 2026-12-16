import { createHash, randomBytes } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { normalizePhone, isValidPhone } from "@/lib/auth/otp";
import { requestMeta } from "@/lib/auth/request";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { toJalali } from "@/lib/jalali";
import { notifyOrderStatus } from "@/lib/notifications";
import { env } from "@/lib/env";
import { initiateZarinpalPayment, isZarinpalRequestPending } from "@/lib/payments/zarinpal";
import { DELIVERY_SLOTS } from "@/lib/delivery-slots";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).min(1).max(50),
  idempotencyKey: z.string().uuid(),
  contact: z.object({
    name: z.string().trim().min(2, "نام و نام خانوادگی را وارد کنید.").max(255),
    phone: z.string().refine((value) => isValidPhone(normalizePhone(value)), "شمارهٔ موبایل معتبر نیست."),
    email: z.string().trim().email("ایمیل معتبر نیست.").max(255).optional().or(z.literal(""))
  }),
  delivery: z.object({
    method: z.enum(["pickup", "courier"]),
    address: z.string().trim().max(2000).optional().or(z.literal("")),
    slot: z.enum(DELIVERY_SLOTS),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    notes: z.string().trim().max(500).optional().or(z.literal("")),
    zoneId: z.string().uuid().optional().or(z.literal(""))
  }),
  paymentMethod: z.enum(["card_to_card", "cash_on_delivery", "online"]),
  discountCode: z.string().trim().max(50).optional().or(z.literal("")),
  pointsToRedeem: z.number().int().min(0).max(2147483647).default(0),
  termsAccepted: z.literal(true)
});

function setOrderAccessCookies(response: NextResponse, orderNumber: string, token: string): void {
  const common = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict" as const,
    maxAge: 60 * 60 * 24 * 30
  };
  response.cookies.set(`tart_track_${orderNumber}`, token, { ...common, path: `/orders/${orderNumber}` });
  response.cookies.set(`tart_order_${orderNumber}`, token, { ...common, path: `/api/orders/${orderNumber}` });
}

function checkoutMessage(error: string): string {
  if (error.includes("checkout:empty_cart")) return "سبد خرید خالی است.";
  if (error.includes("checkout:duplicate_products")) return "سبد خرید نامعتبر است؛ صفحه را تازه کنید.";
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
  if (error.includes("checkout:points_login_required")) return "برای مصرف امتیاز باید وارد حساب خود شوید.";
  if (error.includes("checkout:points_insufficient")) return "موجودی امتیاز برای این سفارش کافی نیست؛ مقدار را به‌روز کنید.";
  if (error.includes("checkout:points_ineligible")) return "تعداد امتیاز از مبلغ قابل‌تخفیف سفارش بیشتر است.";
  if (error.includes("checkout:points_invalid")) return "تعداد امتیاز معتبر نیست.";
  if (error.includes("checkout:courier_unavailable")) return "ارسال با پیک فعلاً در دسترس نیست؛ تحویل حضوری را انتخاب کنید.";
  return "ثبت سفارش انجام نشد؛ دوباره تلاش کنید.";
}

export async function POST(request: Request) {
  const limit = checkRateLimit(request, "order-create", 20, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد ثبت سفارش از این اتصال زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message ?? "ورودی نامعتبر است." }, { status: 400 });
  }

  const input = parsed.data;
  const deliveryDate = new Date(`${input.delivery.date}T12:00:00+03:30`);
  if (Number.isNaN(deliveryDate.getTime()) || deliveryDate.toISOString().slice(0, 10) !== input.delivery.date) {
    return NextResponse.json({ ok: false, message: "روز تحویل معتبر نیست." }, { status: 400 });
  }

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    const qty = (quantities.get(item.productId) ?? 0) + item.qty;
    if (qty > 99) return NextResponse.json({ ok: false, message: "تعداد محصول از حد مجاز بیشتر است." }, { status: 400 });
    quantities.set(item.productId, qty);
  }

  if (input.paymentMethod === "online" && !env.zarinpalMerchantId) {
    return NextResponse.json({ ok: false, message: "درگاه زرین‌پال پیکربندی نشده است؛ شناسهٔ پذیرنده را تنظیم کنید یا روش پرداخت دیگری برگزینید." }, { status: 503 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const session = await getCustomerSession();
  if (input.pointsToRedeem > 0 && !session) {
    return NextResponse.json({ ok: false, message: "برای مصرف امتیاز باید وارد حساب خود شوید." }, { status: 401 });
  }
  const meta = requestMeta(request);
  const trackingToken = randomBytes(32).toString("hex");
  const trackingTokenHash = createHash("sha256").update(trackingToken).digest("hex");
  const phone = normalizePhone(input.contact.phone);
  const ip = meta.ip && isIP(meta.ip) ? meta.ip : null;

  const { jy } = toJalali(new Date());
  const { data, error } = await supabase.rpc("create_store_order_with_rewards", {
    p_order: {
      idempotency_key: input.idempotencyKey,
      tracking_token_hash: trackingTokenHash,
      customer_id: session?.customer.id ?? null,
      customer_name: input.contact.name,
      customer_phone: phone,
      customer_email: input.contact.email || null,
      delivery_method: input.delivery.method,
      delivery_address: input.delivery.address ?? "",
      delivery_city: "کاشمر",
      delivery_time_slot: input.delivery.slot,
      delivery_date: input.delivery.date,
      delivery_notes: input.delivery.notes ?? "",
      delivery_zone_id: input.delivery.zoneId || null,
      payment_method: input.paymentMethod,
      discount_code: input.discountCode ?? "",
      loyalty_points_to_redeem: input.pointsToRedeem,
      terms_accepted: input.termsAccepted,
      ip,
      user_agent: meta.userAgent
    },
    p_items: [...quantities].map(([productId, qty]) => ({ productId, qty })),
    p_jalali_year: jy
  });

  if (error || !data?.ok || !data.orderNumber) {
    const message = checkoutMessage(error?.message ?? "");
    const status = error?.message?.includes("checkout:discount") ? 409 : error?.message?.includes("checkout:") ? 409 : 500;
    return NextResponse.json({ ok: false, message }, { status });
  }

  if (data.orderId && !data.reused) {
    await notifyOrderStatus(data.orderId, "new", data.orderNumber, phone, input.contact.email || null, input.contact.name);
  }

  let paymentUrl: string | undefined;
  if (input.paymentMethod === "online") {
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id, order_number, total, customer_phone, customer_email, payment_status, payment_authority")
      .eq("id", data.orderId)
      .maybeSingle();
    if (orderError || !order) {
      const failedResponse = NextResponse.json({ ok: false, message: "سفارش ثبت شد، اما اطلاعات پرداخت بارگذاری نشد؛ دوباره تلاش کنید.", orderNumber: data.orderNumber }, { status: 503 });
      if (!data.reused) setOrderAccessCookies(failedResponse, data.orderNumber, trackingToken);
      return failedResponse;
    }
    if (data.reused && (order.payment_status === "paid" || order.payment_status === "refunded")) {
      return NextResponse.json({ ok: false, message: "این سفارش قبلاً پرداخت یا بازپرداخت شده است؛ از صفحهٔ پیگیری سفارش وضعیت را ببینید.", orderNumber: data.orderNumber }, { status: 409 });
    }
    if (data.reused && order.payment_status === "pending" && order.payment_authority) {
      if (isZarinpalRequestPending(order.payment_authority)) {
        return NextResponse.json({ ok: false, message: "پیوند پرداخت این سفارش در حال دریافت است؛ چند لحظه دیگر از صفحهٔ پیگیری تلاش کنید.", orderNumber: data.orderNumber }, { status: 409 });
      }
      paymentUrl = `https://payment.zarinpal.com/pg/StartPay/${encodeURIComponent(order.payment_authority)}`;
    } else {
      const payment = await initiateZarinpalPayment(supabase, order);
      if (!payment.ok) {
        const failedResponse = NextResponse.json({ ok: false, message: payment.message, orderNumber: data.orderNumber }, { status: 503 });
        if (!data.reused) setOrderAccessCookies(failedResponse, data.orderNumber, trackingToken);
        return failedResponse;
      }
      paymentUrl = payment.paymentUrl;
    }
  }

  const response = NextResponse.json({ ok: true, orderNumber: data.orderNumber, ...(paymentUrl ? { paymentUrl } : {}) });
  if (!data.reused) setOrderAccessCookies(response, data.orderNumber, trackingToken);
  return response;
}
