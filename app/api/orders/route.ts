import { createHash, randomBytes, randomInt } from "node:crypto";
import { isIP } from "node:net";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { normalizePhone, isValidPhone } from "@/lib/auth/otp";
import { requestMeta } from "@/lib/auth/request";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali, toJalali } from "@/lib/jalali";
import { notifyOrderStatus } from "@/lib/notifications";
import { checkoutMessage, giftRecipientSmsMessage, orderPlacedSmsMessage } from "@/lib/order";
import { sendSms } from "@/lib/auth/sms";
import { isOnlinePaymentAvailable } from "@/lib/env";
import { zodFirstError } from "@/lib/validation";
import { initiateZarinpalPayment, isZarinpalRequestPending, paymentUrlForAuthority } from "@/lib/payments/zarinpal";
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
  paymentMethod: z.enum(["card_to_card", "cash_on_delivery", "online", "bank_transfer", "wholesale_credit"]),
  discountCode: z.string().trim().max(50).optional().or(z.literal("")),
  referralCode: z.string().trim().max(30).optional().or(z.literal("")),
  pointsToRedeem: z.number().int().min(0).max(2147483647).default(0),
  walletAmountToUse: z.number().int().min(0).max(2147483647).default(0),
  termsAccepted: z.literal(true),
  gift: z
    .object({
      recipientName: z
        .string({ invalid_type_error: "نام گیرندهٔ هدیه را وارد کنید.", required_error: "نام گیرندهٔ هدیه را وارد کنید." })
        .trim()
        .min(2, "نام گیرندهٔ هدیه را کامل وارد کنید.")
        .max(120, "نام گیرندهٔ هدیه طولانی است."),
      recipientPhone: z
        .string({ invalid_type_error: "شمارهٔ موبایل گیرندهٔ هدیه را وارد کنید.", required_error: "شمارهٔ موبایل گیرندهٔ هدیه را وارد کنید." })
        .transform((value) => normalizePhone(value))
        .refine((value) => isValidPhone(value), "شمارهٔ موبایل گیرندهٔ هدیه معتبر نیست."),
      message: z
        .string({ invalid_type_error: "پیام کارت هدیه نامعتبر است." })
        .trim()
        .max(120, "پیام روی کارت هدیه حداکثر ۱۲۰ نویسه است.")
        .optional()
        .or(z.literal(""))
    })
    .optional()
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

export async function POST(request: Request) {
  const limit = checkRateLimit(request, "order-create", 20, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد ثبت سفارش از این اتصال زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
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

  if (input.paymentMethod === "online" && !isOnlinePaymentAvailable()) {
    return NextResponse.json({ ok: false, message: "درگاه زرین‌پال پیکربندی نشده است؛ شناسهٔ پذیرنده را تنظیم کنید یا روش پرداخت دیگری برگزینید." }, { status: 503 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const session = await getCustomerSession();
  if (input.pointsToRedeem > 0 && !session) {
    return NextResponse.json({ ok: false, message: "برای مصرف امتیاز باید وارد حساب خود شوید." }, { status: 401 });
  }
  if (input.walletAmountToUse > 0 && !session) {
    return NextResponse.json({ ok: false, message: "برای مصرف کیف پول باید وارد حساب خود شوید." }, { status: 401 });
  }
  const { data: wholesaleTerms } = session
    ? await supabase.from("wholesale_customer_terms").select("is_active, payment_methods").eq("customer_id", session.customer.id).maybeSingle()
    : { data: null };
  const isWholesale = Boolean(wholesaleTerms?.is_active);
  if ((input.paymentMethod === "bank_transfer" || input.paymentMethod === "wholesale_credit") && !isWholesale) {
    return NextResponse.json({ ok: false, message: "این روش پرداخت فقط برای خریدار عمدهٔ تأییدشده فعال است." }, { status: 403 });
  }
  if (isWholesale && !(wholesaleTerms?.payment_methods ?? []).includes(input.paymentMethod)) {
    return NextResponse.json({ ok: false, message: "این روش پرداخت در شرایط حساب عمدهٔ شما فعال نیست." }, { status: 403 });
  }
  if (isWholesale && input.gift) {
    return NextResponse.json({ ok: false, message: "سفارش هدیه برای خرید عمده فعال نیست." }, { status: 403 });
  }
  const meta = requestMeta(request);
  const trackingToken = randomBytes(32).toString("hex");
  const trackingTokenHash = createHash("sha256").update(trackingToken).digest("hex");

  /* کد پیگیری هدیه برای گیرنده: ۶ نویسهٔ بدون ابهام؛ هش آن همراه سفارش ذخیره می‌شود */
  const giftCode = input.gift
    ? `G${Array.from({ length: 6 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[randomInt(31)]).join("")}`
    : null;
  const giftCodeHash = giftCode ? createHash("sha256").update(giftCode).digest("hex") : null;

  const phone = normalizePhone(input.contact.phone);
  const ip = meta.ip && isIP(meta.ip) ? meta.ip : null;

  const { jy } = toJalali(new Date());
  const pOrder = {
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
    referral_code: input.referralCode ?? "",
    loyalty_points_to_redeem: input.pointsToRedeem,
    wallet_amount_to_use: input.walletAmountToUse,
    terms_accepted: input.termsAccepted,
    ip,
    user_agent: meta.userAgent
  };
  const pItems = [...quantities].map(([productId, qty]) => ({ productId, qty }));
  const rpcName = isWholesale ? "create_store_order_with_wholesale" : "create_store_order_with_wallet";
  let { data, error } = await supabase.rpc(rpcName, {
    p_order: pOrder,
    p_items: pItems,
    p_jalali_year: jy
  });

  /* تا migration کیف پول اعمال نشده، تسویهٔ بدون کیف پول مسیر قدیمی می‌رود */
  if (error && /create_store_order_with_wallet/.test(error.message ?? "") && input.walletAmountToUse === 0) {
    ({ data, error } = await supabase.rpc("create_store_order_with_rewards", {
      p_order: { ...pOrder },
      p_items: pItems,
      p_jalali_year: jy
    }));
  }

  if (error || !data?.ok || !data.orderNumber) {
    const message = checkoutMessage(error?.message ?? "");
    const status = error?.message?.includes("checkout:discount") ? 409 : error?.message?.includes("checkout:") ? 409 : 500;
    return NextResponse.json({ ok: false, message }, { status });
  }

  if (data.orderId && !data.reused) {
    /* پیامک ثبت سفارش با روش تحویل، روز و بازهٔ انتخابی و پیوند پیگیری */
    const whenText = `${formatJalali(deliveryDate, true)}، بازهٔ ${input.delivery.slot}`;
    await notifyOrderStatus(
      data.orderId,
      "new",
      data.orderNumber,
      phone,
      input.contact.email || null,
      input.contact.name,
      orderPlacedSmsMessage(data.orderNumber, input.delivery.method, whenText)
    );

    /* نامی که همراه نشانی/تحویل نوشته شده، اگر نام حساب هنوز پیش‌فرض است، در پروفایل هم ثبت می‌شود */
    if (session) {
      const enteredName = input.contact.name.trim();
      const accountName = String(session.customer.full_name ?? "").trim();
      if (enteredName.length >= 2 && enteredName !== accountName && (accountName.length < 2 || accountName === "مشتری نان تارت")) {
        await supabase.from("customers").update({ full_name: enteredName }).eq("id", session.customer.id);
      }
    }

    /* داده‌های هدیه همراه سفارش ذخیره می‌شوند و کد پیگیری گیرنده پیامک می‌شود؛
       خطای ارسال پیامک یا ثبت هدیه هرگز روند سفارش را نمی‌گیرد. */
    if (input.gift && giftCodeHash) {
      const { error: giftError } = await supabase
        .from("orders")
        .update({
          is_gift: true,
          gift_recipient_name: input.gift.recipientName,
          gift_recipient_phone: input.gift.recipientPhone,
          gift_message: input.gift.message || null,
          gift_access_code_hash: giftCodeHash
        })
        .eq("id", data.orderId);
      if (!giftError && input.gift.recipientPhone) {
        const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir").replace(/\/$/, "");
        await sendSms(
          input.gift.recipientPhone,
          giftRecipientSmsMessage(data.orderNumber, giftCode ?? "", siteUrl),
          "manual"
        );
      }
    }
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
      paymentUrl = paymentUrlForAuthority(order.payment_authority);
    } else if ((order.total ?? 0) <= 0) {
      /* کل مبلغ با کیف پول/امتیاز پوشش داده شده؛ درگاه با مبلغ صفر معنا ندارد */
      paymentUrl = undefined;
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
