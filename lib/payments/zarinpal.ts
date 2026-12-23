import { randomUUID } from "node:crypto";
import type { DbClient } from "@/lib/db-client";
import { env } from "@/lib/env";

const REQUESTING_PREFIX = "__zarinpal_requesting__:";
const TEST_AUTHORITY_PREFIX = "TEST-";

export function isZarinpalRequestPending(authority: string | null): boolean {
  return Boolean(authority?.startsWith(REQUESTING_PREFIX));
}

/** پرداخت آزمایشی (بدون درگاه واقعی) شناسه‌ای با پیشوند TEST- دارد. */
export function isTestPaymentAuthority(authority: string | null | undefined): boolean {
  return Boolean(authority?.startsWith(TEST_AUTHORITY_PREFIX));
}

/** نشانی پرداخت: برای شناسهٔ آزمایشی صفحهٔ درگاه شبیه‌سازی‌شدهٔ خودمان، وگرنه زرین‌پال واقعی. */
export function paymentUrlForAuthority(authority: string): string {
  return isTestPaymentAuthority(authority)
    ? `/payments/test-gateway?authority=${encodeURIComponent(authority)}`
    : `https://payment.zarinpal.com/pg/StartPay/${encodeURIComponent(authority)}`;
}

/**
 * درخواست شناسهٔ پرداخت از زرین‌پال برای هر پرداخت آنلاین (سفارش یا شارژ کیف پول).
 * در حالت آزمایشی بدون تماس با درگاه، شناسهٔ TEST- ساخته می‌شود.
 */
export async function requestZarinpalAuthority(input: {
  amount: number;
  callbackUrl: string;
  description: string;
  mobile: string;
  email?: string | null;
  metadata?: Record<string, string>;
}): Promise<{ ok: true; authority: string } | { ok: false; message: string }> {
  if (!env.zarinpalMerchantId && !env.paymentTestMode) {
    return { ok: false, message: "درگاه زرین‌پال پیکربندی نشده است؛ شناسهٔ پذیرندهٔ ZARINPAL_MERCHANT_ID را تنظیم کنید." };
  }
  if (!Number.isSafeInteger(input.amount) || input.amount < 1) {
    return { ok: false, message: "مبلغ پرداخت آنلاین معتبر نیست." };
  }
  if (env.paymentTestMode) {
    return { ok: true, authority: `${TEST_AUTHORITY_PREFIX}${randomUUID().replace(/-/g, "")}` };
  }

  try {
    const response = await fetch(`${apiBase}/request.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        merchant_id: env.zarinpalMerchantId,
        amount: input.amount,
        currency: "IRT",
        callback_url: input.callbackUrl,
        description: input.description,
        metadata: {
          mobile: input.mobile,
          ...(input.email ? { email: input.email } : {}),
          ...(input.metadata ?? {})
        }
      }),
      signal: AbortSignal.timeout(15000)
    });
    const result = (await response.json().catch(() => null)) as ZarinpalResponse | null;
    const gatewayAuthority = result?.data?.authority;
    if (!response.ok || result?.data?.code !== 100 || !gatewayAuthority) {
      return { ok: false, message: `درخواست پرداخت زرین‌پال ناموفق بود: ${gatewayError(result)}` };
    }
    return { ok: true, authority: gatewayAuthority };
  } catch {
    return { ok: false, message: "ارتباط با زرین‌پال برقرار نشد؛ تنظیمات درگاه و اتصال سرور را بررسی کنید." };
  }
}

const apiBase = "https://payment.zarinpal.com/pg/v4/payment";

type ZarinpalResponse = {
  data?: {
    code?: number;
    message?: string;
    authority?: string;
    ref_id?: number | string;
  };
  errors?: { code?: number; message?: string } | Array<{ code?: number; message?: string }>;
};

function gatewayError(result: ZarinpalResponse | null): string {
  const error = Array.isArray(result?.errors) ? result.errors[0] : result?.errors;
  return error?.message || result?.data?.message || "پاسخ درگاه زرین‌پال قابل‌خواندن نیست.";
}

export async function initiateZarinpalPayment(
  supabase: DbClient,
  order: {
    id: string;
    order_number: string;
    total: number;
    customer_phone: string;
    customer_email: string | null;
    payment_status: string;
    payment_authority: string | null;
  }
): Promise<{ ok: true; paymentUrl: string } | { ok: false; message: string }> {
  if (!env.zarinpalMerchantId && !env.paymentTestMode) {
    return { ok: false, message: "درگاه زرین‌پال پیکربندی نشده است؛ شناسهٔ پذیرندهٔ ZARINPAL_MERCHANT_ID را تنظیم کنید." };
  }
  if (!Number.isSafeInteger(order.total) || order.total < 1) {
    return { ok: false, message: "مبلغ سفارش برای پرداخت آنلاین معتبر نیست." };
  }

  const reservation = `${REQUESTING_PREFIX}${randomUUID()}`;
  let claim = supabase
    .from("orders")
    .update({ payment_authority: reservation, payment_gateway: "zarinpal", payment_status: "pending" })
    .eq("id", order.id)
    .in("payment_status", ["pending", "failed"]);
  claim = order.payment_authority
    ? claim.eq("payment_authority", order.payment_authority)
    : claim.is("payment_authority", null);
  const { data: claimed, error: claimError } = await claim.select("id").maybeSingle();
  if (claimError || !claimed) {
    return { ok: false, message: "پرداخت دیگری برای این سفارش در حال آغاز است یا وضعیت سفارش تغییر کرده؛ صفحه را تازه کنید." };
  }

  const releaseReservation = async () => {
    try {
      await supabase
        .from("orders")
        .update({ payment_authority: null, payment_status: "failed" })
        .eq("id", order.id)
        .eq("payment_authority", reservation)
        .eq("payment_status", "pending");
    } catch {
      // A failed cleanup must not turn a gateway error into an uncaught route failure.
    }
  };

  try {
    let authority: string;
    if (env.paymentTestMode) {
      /* درگاه آزمایشی: بدون تماس با زرین‌پال، شناسهٔ TEST- ساخته و به صفحهٔ درگاه شبیه‌سازی‌شده هدایت می‌شویم */
      authority = `${TEST_AUTHORITY_PREFIX}${randomUUID().replace(/-/g, "")}`;
    } else {
      const response = await fetch(`${apiBase}/request.json`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          merchant_id: env.zarinpalMerchantId,
          amount: order.total,
          currency: "IRT",
          callback_url: `${env.siteUrl.replace(/\/$/, "")}/api/payments/zarinpal/callback`,
          description: `پرداخت سفارش ${order.order_number} مجتمع نان تارت`,
          metadata: {
            mobile: order.customer_phone,
            ...(order.customer_email ? { email: order.customer_email } : {}),
            order_id: order.order_number
          }
        }),
        signal: AbortSignal.timeout(15000)
      });
      const result = (await response.json().catch(() => null)) as ZarinpalResponse | null;
      const gatewayAuthority = result?.data?.authority;
      if (!response.ok || result?.data?.code !== 100 || !gatewayAuthority) {
        await releaseReservation();
        return { ok: false, message: `درخواست پرداخت زرین‌پال ناموفق بود: ${gatewayError(result)}` };
      }
      authority = gatewayAuthority;
    }

    const { data: updated, error } = await supabase
      .from("orders")
      .update({ payment_authority: authority, payment_gateway: "zarinpal", payment_status: "pending" })
      .eq("id", order.id)
      .eq("payment_authority", reservation)
      .eq("payment_status", "pending")
      .select("id")
      .maybeSingle();
    if (error || !updated) {
      await releaseReservation();
      return { ok: false, message: "پیوند پرداخت ساخته شد اما ثبت آن در سفارش کامل نشد؛ دوباره از صفحهٔ پیگیری تلاش کنید." };
    }

    return { ok: true, paymentUrl: paymentUrlForAuthority(authority) };
  } catch {
    await releaseReservation();
    return { ok: false, message: "ارتباط با زرین‌پال برقرار نشد؛ تنظیمات درگاه و اتصال سرور را بررسی کنید." };
  }
}

export async function verifyZarinpalPayment(
  authority: string,
  amount: number
): Promise<{ ok: true; refId: string } | { ok: false; message: string }> {
  /* پرداخت آزمایشی: تأیید محلی بدون تماس با درگاه واقعی */
  if (isTestPaymentAuthority(authority)) {
    return { ok: true, refId: `TEST-${Date.now().toString(36).toUpperCase()}` };
  }
  if (!env.zarinpalMerchantId) {
    return { ok: false, message: "درگاه زرین‌پال پیکربندی نشده است؛ ZARINPAL_MERCHANT_ID را تنظیم کنید." };
  }
  try {
    const response = await fetch(`${apiBase}/verify.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ merchant_id: env.zarinpalMerchantId, amount, currency: "IRT", authority }),
      signal: AbortSignal.timeout(15000)
    });
    const result = (await response.json().catch(() => null)) as ZarinpalResponse | null;
    const code = result?.data?.code;
    if (response.ok && (code === 100 || code === 101) && result?.data?.ref_id !== undefined) {
      return { ok: true, refId: String(result.data.ref_id) };
    }
    return { ok: false, message: `تأیید پرداخت زرین‌پال انجام نشد: ${gatewayError(result)}` };
  } catch {
    return { ok: false, message: "ارتباط با زرین‌پال برای تأیید پرداخت برقرار نشد." };
  }
}

export async function reverseZarinpalPayment(
  authority: string
): Promise<{ ok: true } | { ok: false; message: string }> {
  /* پرداخت آزمایشی: ریورس محلی بدون تماس با درگاه واقعی */
  if (isTestPaymentAuthority(authority)) return { ok: true };
  if (!env.zarinpalMerchantId) {
    return { ok: false, message: "درگاه زرین‌پال پیکربندی نشده است؛ ZARINPAL_MERCHANT_ID را تنظیم کنید." };
  }
  try {
    const response = await fetch(`${apiBase}/reverse.json`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ merchant_id: env.zarinpalMerchantId, authority }),
      signal: AbortSignal.timeout(15000)
    });
    const result = (await response.json().catch(() => null)) as ZarinpalResponse | null;
    if (response.ok && result?.data?.code === 100) return { ok: true };
    const error = Array.isArray(result?.errors) ? result.errors[0] : result?.errors;
    if (error?.code === -63) {
      return { ok: false, message: "زرین‌پال فقط تا ۳۰ دقیقه پس از پرداخت امکان ریورس خودکار می‌دهد؛ این بازپرداخت را از پنل پذیرنده پیگیری کنید." };
    }
    if (error?.code === -62) {
      return { ok: false, message: "IP سرور برای ریورس در درگاه زرین‌پال مجاز نشده است؛ IP سرور را در تنظیمات درگاه ثبت کنید." };
    }
    return { ok: false, message: `ریورس زرین‌پال انجام نشد: ${gatewayError(result)}` };
  } catch {
    return { ok: false, message: "ارتباط با زرین‌پال برای بازپرداخت برقرار نشد." };
  }
}
