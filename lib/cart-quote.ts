import { getCustomerSession } from "@/lib/auth/session";
import { normalizePhone, isValidPhone } from "@/lib/auth/otp";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { normalizeReferralCode } from "@/lib/referrals";
import { checkoutMessage } from "@/lib/order";
import { LOYALTY_TOMAN_PER_POINT } from "@/lib/loyalty";
import { formatToman } from "@/lib/money";

export interface QuoteDiscount {
  id: string;
  code: string;
  title: string | null;
  type: string | null;
  amount: number;
  autoApplied: boolean;
}

export interface QuoteReferral {
  ok: boolean;
  message: string;
  discount: number;
  code?: string;
}

export interface CartQuotePayload {
  ok: true;
  subtotal: number;
  promoDiscount: number;
  discounts: QuoteDiscount[];
  requestedApplied: boolean;
  requestedFailed: boolean;
  requestedMessage: string | null;
  discountMessage: string | null;
  combineWithPoints: boolean;
  combineWithReferral: boolean;
  referral: QuoteReferral | null;
  referralDiscount: number;
  pointsBalance: number;
  maxRedeemablePoints: number;
  pointsToRedeem: number;
  pointsDiscount: number;
  walletBalance: number;
  maxWalletUse: number;
  walletToUse: number;
  walletUsed: number;
}

export type CartQuoteResult =
  | { ok: true; data: CartQuotePayload }
  | { ok: false; status: number; message: string; maxRedeemablePoints?: number; maxWalletUse?: number };

export interface CartQuoteInput {
  items: { productId: string; qty: number }[];
  discountCode?: string;
  referralCode?: string;
  phone?: string;
  pointsToRedeem?: number;
  walletToUse?: number;
  deliveryMethod?: "pickup" | "courier";
  zoneId?: string;
}

function appliedDiscountMessage(discounts: QuoteDiscount[]): string | null {
  if (discounts.length === 0) return null;
  const total = discounts.reduce((sum, entry) => sum + entry.amount, 0);
  if (discounts.length === 1) {
    const [entry] = discounts;
    const verb = entry.autoApplied ? "به‌طور خودکار اعمال شد" : "پذیرفته شد";
    if (entry.type === "free_delivery") {
      return entry.amount > 0
        ? `کد «${entry.code}» ${verb}؛ پیک رایگان — ${formatToman(entry.amount, false)} تومان از هزینهٔ ارسال کم شد.`
        : `کد «${entry.code}» ${verb}؛ پیک رایگان — هزینهٔ ارسال در تسویه صفر می‌شود.`;
    }
    return entry.autoApplied
      ? `کد «${entry.code}» به‌طور خودکار اعمال شد؛ ${formatToman(total, false)} تومان تخفیف.`
      : `کد «${entry.code}» پذیرفته شد؛ ${formatToman(total, false)} تومان تخفیف.`;
  }
  const codes = discounts.map((entry) => `«${entry.code}»`).join(" و ");
  return `کدهای ${codes} اعمال شدند؛ ${formatToman(total, false)} تومان تخفیف.`;
}

/**
 * محاسبهٔ سرور سبد/تسویه: تخفیف خودکار، کد واردشده، کد معرف و امتیاز وفاداری.
 * همهٔ قواعد اعتبارسنجی و انتخاب کد در تابع resolve_store_discounts پایگاه‌داده
 * اجرا می‌شود تا نتیجهٔ پیش‌نمایش با ثبت نهایی سفارش یکسان باشد.
 */
export async function buildCartQuote(
  input: CartQuoteInput,
  options?: { requireSession?: boolean }
): Promise<CartQuoteResult> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { ok: false, status: 503, message: "پایگاه‌داده متصل نیست." };

  const session = await getCustomerSession();
  if (options?.requireSession && !session) {
    return { ok: false, status: 401, message: "برای استفاده از امتیاز وارد حساب خود شوید." };
  }

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    const qty = (quantities.get(item.productId) ?? 0) + item.qty;
    if (qty > 99) return { ok: false, status: 400, message: "تعداد محصول معتبر نیست." };
    quantities.set(item.productId, qty);
  }

  const { data: products, error: productsError } = await supabase
    .from("products")
    .select("id, price, is_active, category_id")
    .in("id", [...quantities.keys()]);
  if (productsError) {
    return { ok: false, status: 503, message: "خواندن محصولات سبد انجام نشد؛ دوباره تلاش کنید." };
  }
  if ((products ?? []).length !== quantities.size) {
    return { ok: false, status: 409, message: "یکی از محصولات سبد دیگر در دسترس نیست." };
  }

  const productsById = new Map((products ?? []).map((product) => [product.id, product]));
  let subtotal = 0;
  const lines: { productId: string; categoryId: string | null; lineTotal: number; unitPrice: number; qty: number }[] = [];
  for (const [productId, qty] of quantities) {
    const product = productsById.get(productId);
    if (!product?.is_active || Number(product.price) <= 0) {
      return { ok: false, status: 409, message: "یکی از محصولات سبد قیمت یا موجودی معتبر ندارد." };
    }
    const unitPrice = Number(product.price);
    const lineTotal = unitPrice * qty;
    subtotal += lineTotal;
    lines.push({ productId, categoryId: product.category_id ?? null, lineTotal, unitPrice, qty });
  }

  let shipping = 0;
  const deliveryMethod = input.deliveryMethod === "courier" || input.deliveryMethod === "pickup"
    ? input.deliveryMethod
    : null;
  if (deliveryMethod === "courier") {
    let zone: { base_cost?: number | null; free_delivery_threshold?: number | null } | null = null;
    if (input.zoneId) {
      const { data: selected } = await supabase
        .from("delivery_zones")
        .select("base_cost, free_delivery_threshold, is_active")
        .eq("id", input.zoneId)
        .maybeSingle();
      if (selected?.is_active) zone = selected;
    }
    if (!zone) {
      const { data: zones } = await supabase
        .from("delivery_zones")
        .select("base_cost, free_delivery_threshold")
        .eq("is_active", true)
        .order("sort_order")
        .limit(1);
      zone = zones?.[0] ?? null;
    }
    if (zone) {
      const threshold = zone.free_delivery_threshold === null || zone.free_delivery_threshold === undefined
        ? null
        : Number(zone.free_delivery_threshold);
      shipping = threshold !== null && subtotal >= threshold ? 0 : Math.max(0, Number(zone.base_cost) || 0);
    }
  }

  let customer: {
    id: string;
    is_vip: boolean;
    total_orders: number;
    loyalty_points_balance: number;
    wallet_balance: number;
  } | null = null;
  if (session) {
    let row: typeof customer = null;
    let customerError: { message: string } | null = null;
    /* اگر ستون کیف پول هنوز اعمال نشده باشد، همان مبلغ صفر فرض می‌شود */
    ({ data: row, error: customerError } = await supabase
      .from("customers")
      .select("id, is_vip, total_orders, loyalty_points_balance, wallet_balance")
      .eq("id", session.customer.id)
      .maybeSingle());
    if (customerError) {
      const { data: fallbackRow, error: fallbackError } = await supabase
        .from("customers")
        .select("id, is_vip, total_orders, loyalty_points_balance")
        .eq("id", session.customer.id)
        .maybeSingle();
      if (fallbackError) {
        return { ok: false, status: 503, message: "حساب مشتری در دسترس نیست." };
      }
      row = { ...(fallbackRow ?? {}), wallet_balance: 0 } as typeof customer;
    }
    customer = row;
  }

  const pointsToRedeem = Math.max(0, Math.trunc(Number(input.pointsToRedeem ?? 0)));
  if (pointsToRedeem > 0 && !customer) {
    return { ok: false, status: 401, message: "برای استفاده از امتیاز وارد حساب خود شوید." };
  }

  const discountCode = String(input.discountCode ?? "").trim();
  const referralCode = normalizeReferralCode(input.referralCode ?? "");
  const hasReferral = referralCode !== "";
  const guestPhoneRaw = normalizePhone(String(input.phone ?? ""));
  const guestPhone = guestPhoneRaw && isValidPhone(guestPhoneRaw) ? guestPhoneRaw : "";

  let referralPreview: { ok: boolean; message?: string; discount?: number; code?: string } | null = null;
  if (hasReferral) {
    const { data, error } = await supabase.rpc("preview_referral_code", {
      p_code: referralCode,
      p_customer_id: customer?.id ?? null,
      p_phone: guestPhone || null,
      p_subtotal: subtotal
    });
    if (error) {
      return { ok: false, status: 503, message: "بررسی کد معرف انجام نشد؛ دوباره تلاش کنید." };
    }
    referralPreview = data ?? { ok: false, message: "کد معرف معتبر نیست.", discount: 0 };
  }

  const { data: resolved, error: resolvedError } = await supabase.rpc("resolve_store_discounts", {
    p_requested_code: discountCode,
    p_subtotal: subtotal,
    p_lines: lines,
    p_customer_id: customer?.id ?? null,
    p_has_referral: hasReferral,
    p_points_requested: pointsToRedeem,
    p_delivery_method: deliveryMethod,
    p_shipping: shipping,
    p_lock: false
  });
  if (resolvedError || !resolved?.ok) {
    return { ok: false, status: 503, message: "محاسبهٔ تخفیف انجام نشد؛ دوباره تلاش کنید." };
  }

  const rawDiscounts = Array.isArray(resolved.discounts) ? resolved.discounts : [];
  const discounts: QuoteDiscount[] = rawDiscounts.map((entry: Record<string, unknown>) => ({
    id: String(entry.id),
    code: String(entry.code),
    title: typeof entry.title === "string" ? entry.title : null,
    type: typeof entry.type === "string" ? entry.type : null,
    amount: Number(entry.amount) || 0,
    autoApplied: Boolean(entry.autoApplied)
  }));
  const promoDiscount = discounts.reduce((sum, entry) => sum + entry.amount, 0);
  const requestedError = typeof resolved.requestedError === "string" && resolved.requestedError
    ? resolved.requestedError
    : null;
  const requestedNote = typeof resolved.requestedNote === "string" && resolved.requestedNote
    ? resolved.requestedNote
    : null;
  const requestedMessage = requestedError
    ? checkoutMessage(requestedError)
    : requestedNote === "checkout:discount_best_only"
      ? "فقط بهترین کد تخفیف اعمال می‌شود؛ کد واردشده تخفیف کمتری داشت."
      : null;
  const discountMessage = appliedDiscountMessage(discounts);

  let referral: QuoteReferral | null = null;
  let referralDiscount = 0;
  if (hasReferral) {
    const preview = referralPreview ?? { ok: false, message: "کد معرف معتبر نیست.", discount: 0 };
    if (preview.ok) {
      const available = Math.max(0, subtotal - promoDiscount);
      const { data: finalPreview, error: finalError } = await supabase.rpc("preview_referral_code", {
        p_code: preview.code ?? referralCode,
        p_customer_id: customer?.id ?? null,
        p_phone: guestPhone || null,
        p_subtotal: available
      });
      if (finalError) {
        return { ok: false, status: 503, message: "بررسی کد معرف انجام نشد؛ دوباره تلاش کنید." };
      }
      const applied = finalPreview ?? preview;
      if (applied.ok) {
        const code = String(applied.code ?? preview.code ?? referralCode);
        referralDiscount = Math.max(0, Math.min(Number(applied.discount ?? 0), available));
        referral = {
          ok: true,
          code,
          discount: referralDiscount,
          message: `کد معرف «${code}» پذیرفته شد؛ ${formatToman(referralDiscount, false)} تومان تخفیف روی اولین سفارش.`
        };
      } else {
        referral = {
          ok: false,
          message: String(applied.message ?? "کد معرف معتبر نیست."),
          discount: 0
        };
      }
    } else {
      referral = {
        ok: false,
        message: String(preview.message ?? "کد معرف معتبر نیست."),
        discount: 0
      };
    }
  }

  const pointsBalance = customer ? Math.max(0, Number(customer.loyalty_points_balance ?? 0)) : 0;
  const maxRedeemablePoints = customer
    ? Math.min(
        pointsBalance,
        Math.floor(Math.max(0, subtotal - promoDiscount - referralDiscount) / LOYALTY_TOMAN_PER_POINT)
      )
    : 0;
  if (pointsToRedeem > maxRedeemablePoints) {
    return {
      ok: false,
      status: 409,
      message: "امتیاز انتخاب‌شده از موجودی یا مبلغ قابل‌استفاده بیشتر است.",
      maxRedeemablePoints
    };
  }

  /* کیف پول: تمام یا بخشی از موجودی، کنار امتیاز و تخفیف؛ سقف مصرف هم موجودی
     کیف پول است و هم مبلغ باقی‌ماندهٔ سفارش که در سرور ثبت نهایی دوباره بررسی می‌شود. */
  const walletBalance = customer ? Math.max(0, Number(customer.wallet_balance ?? 0)) : 0;
  const payable = Math.max(0, subtotal - promoDiscount - referralDiscount - pointsToRedeem * LOYALTY_TOMAN_PER_POINT + shipping);
  const maxWalletUse = Math.min(walletBalance, payable);
  const walletToUse = Math.max(0, Math.trunc(Number(input.walletToUse ?? 0)));
  if (walletToUse > 0 && !customer) {
    return {
      ok: false,
      status: 401,
      message: "برای مصرف کیف پول باید وارد حساب خود شوید.",
      maxWalletUse: 0
    };
  }
  if (walletToUse > walletBalance) {
    return {
      ok: false,
      status: 409,
      message: `موجودی کیف پول برای این مبلغ کافی نیست؛ حداکثر ${formatToman(walletBalance, false)} تومان قابل استفاده است. مبلغ کمتر وارد کنید تا بقیه با روش پرداخت معمول تکمیل شود.`,
      maxWalletUse
    };
  }
  if (walletToUse > payable) {
    return {
      ok: false,
      status: 409,
      message: "مبلغ کیف پول انتخابی از مبلغ باقی‌ماندهٔ سفارش بیشتر است.",
      maxWalletUse
    };
  }

  return {
    ok: true,
    data: {
      ok: true,
      subtotal,
      promoDiscount,
      discounts,
      requestedApplied: Boolean(resolved.requestedApplied),
      requestedFailed: Boolean(requestedError),
      requestedMessage,
      discountMessage,
      combineWithPoints: resolved.combineWithPoints !== false,
      combineWithReferral: resolved.combineWithReferral !== false,
      referral,
      referralDiscount,
      pointsBalance,
      maxRedeemablePoints,
      pointsToRedeem,
      pointsDiscount: pointsToRedeem * LOYALTY_TOMAN_PER_POINT,
      walletBalance,
      maxWalletUse,
      walletToUse,
      walletUsed: Math.min(walletToUse, maxWalletUse)
    }
  };
}
