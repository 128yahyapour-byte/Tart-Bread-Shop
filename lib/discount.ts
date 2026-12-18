import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { DbClient } from "@/lib/db-client";
import { faNumber, formatToman } from "@/lib/money";
import { discountRuleText, discountTiers, discountTypeLabel, discountTypeHint } from "@/lib/discount-types";

export interface DiscountCheckInput {
  code: string;
  subtotal: number;
  itemCounts: { productId: string; qty: number }[];
  customer?: { id: string; isVip: boolean; hasOrderedBefore: boolean; isNew: boolean } | null;
  /** برای کد «پیک رایگان»: روش تحویل و محدودهٔ انتخاب‌شده در تسویه */
  delivery?: { method?: string | null; zoneId?: string | null } | null;
}

export interface DiscountCheckResult {
  ok: boolean;
  message: string;
  discount: number;
  discountId?: string;
  code?: string;
  type?: string;
  typeLabel?: string;
  explanation?: string;
}

/**
 * اعتبارسنجی کامل کد تخفیف: وجود، فعال‌بودن، انقضا، سقف کل مصرف، سقف مصرف هر
 * مشتری، حداقل مبلغ سفارش، فقط اولین سفارش، فقط مشتریان جدید، فقط ویژه‌ها و
 * محدودیت محصول/دسته.
 *
 * انواع تخفیف: درصدی و مبلغ ثابت مثل قبل؛ پیک رایگان (هزینهٔ ارسال با پیک)،
 * بخر و ببر (با خرید buy_qty عدد، free_qty عدد رایگان)، تخفیف پله‌ای بر اساس
 * تعداد هر نان، و هدیهٔ خوش‌آمد برای اولین سفارش.
 */
export async function validateDiscount(
  input: DiscountCheckInput,
  client?: DbClient | null
): Promise<DiscountCheckResult> {
  const supabase = client ?? getSupabaseAdmin();
  if (!supabase) return { ok: false, message: "پایگاه‌داده متصل نیست.", discount: 0 };

  const code = input.code.trim().toUpperCase();
  if (!code) return { ok: false, message: "کد تخفیف را وارد کنید.", discount: 0 };

  const { data: discount, error } = await supabase
    .from("discount_codes")
    .select("*")
    .eq("code", code)
    .maybeSingle();
  if (error || !discount) return { ok: false, message: "این کد تخفیف شناخته نشد.", discount: 0 };
  if (!discount.is_active) return { ok: false, message: "این کد تخفیف غیرفعال است.", discount: 0 };
  if (discount.starts_at && new Date(discount.starts_at).getTime() > Date.now()) {
    return { ok: false, message: "این کد هنوز فعال نشده است.", discount: 0 };
  }
  if (discount.expires_at && new Date(discount.expires_at).getTime() < Date.now()) {
    return { ok: false, message: "این کد تخفیف منقضی شده است.", discount: 0 };
  }
  if (discount.max_uses !== null && (discount.used_count ?? 0) >= discount.max_uses) {
    return { ok: false, message: "ظرفیت استفاده از این کد پر شده است.", discount: 0 };
  }
  if (input.subtotal < (discount.min_order_amount ?? 0)) {
    return {
      ok: false,
      message: `این کد برای سفارش بالای ${discount.min_order_amount.toLocaleString("fa-IR")} تومان است.`,
      discount: 0
    };
  }
  if (discount.vip_only && !(input.customer?.isVip)) {
    return { ok: false, message: "این کد فقط برای مشتریان ویژه است.", discount: 0 };
  }
  if (discount.first_order_only && (input.customer?.hasOrderedBefore ?? false)) {
    return { ok: false, message: "این کد فقط برای اولین سفارش است.", discount: 0 };
  }
  if (discount.type === "welcome" && (input.customer?.hasOrderedBefore ?? false)) {
    return { ok: false, message: "این کد فقط برای اولین سفارش است.", discount: 0 };
  }
  if (discount.new_customers_only && !(input.customer?.isNew ?? false)) {
    return { ok: false, message: "این کد فقط برای مشتریان جدید است.", discount: 0 };
  }
  if (input.customer) {
    const { count } = await supabase
      .from("discount_usage")
      .select("id", { count: "exact", head: true })
      .eq("discount_id", discount.id)
      .eq("customer_id", input.customer.id);
    if ((count ?? 0) >= (discount.max_uses_per_customer ?? 1)) {
      return { ok: false, message: "قبلاً از این کد استفاده کرده‌اید.", discount: 0 };
    }
  }

  // قیمت و دستهٔ همهٔ اقلام برای محدودیت محصول/دسته و انواع بخر و ببر و پله‌ای لازم است.
  const { data: products } = await supabase
    .from("products")
    .select("id, category_id, price")
    .in("id", input.itemCounts.map((item) => item.productId));
  const byId = new Map(
    ((products ?? []) as { id: string; category_id: string | null; price: number }[]).map((product) => [product.id, product])
  );
  const appliesTo: string = discount.applies_to ?? "all";
  const appliesToIds: string[] = discount.applies_to_ids ?? [];
  const isEligible = (productId: string): boolean => {
    const product = byId.get(productId);
    if (!product) return false;
    if (appliesTo === "all") return true;
    if (appliesTo === "product") return appliesToIds.includes(product.id);
    if (appliesTo === "category") return appliesToIds.includes(product.category_id ?? "");
    return false;
  };

  let eligibleSubtotal = input.subtotal;
  if (appliesTo !== "all") {
    eligibleSubtotal = input.itemCounts.reduce((sum, item) => {
      const product = byId.get(item.productId);
      return product && isEligible(item.productId) ? sum + Number(product.price) * item.qty : sum;
    }, 0);
    if (eligibleSubtotal === 0) {
      return { ok: false, message: "این کد فقط برای محصولات خاصی اعتبار دارد.", discount: 0 };
    }
  }

  const type = String(discount.type ?? "fixed");
  const ruleText = discountRuleText(discount);
  let amount = 0;

  if (type === "percent") {
    amount = Math.round((eligibleSubtotal * Number(discount.value ?? 0)) / 100);
    if (discount.max_discount_amount) amount = Math.min(amount, Number(discount.max_discount_amount));
  } else if (type === "free_delivery") {
    const method = input.delivery?.method ?? null;
    if (method && method !== "courier") {
      return { ok: false, message: "این کد فقط برای سفارش‌های با ارسال پیک است؛ روش تحویل را تغییر دهید.", discount: 0 };
    }
    if (method === "courier") {
      let zone: { base_cost?: number | null; free_delivery_threshold?: number | null } | null = null;
      const zoneId = input.delivery?.zoneId ?? "";
      if (zoneId) {
        const { data: selected } = await supabase
          .from("delivery_zones")
          .select("base_cost, free_delivery_threshold, is_active")
          .eq("id", zoneId)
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
        const shipping = threshold !== null && input.subtotal >= threshold ? 0 : Math.max(0, Number(zone.base_cost) || 0);
        amount = Math.min(shipping, input.subtotal);
      }
    }
  } else if (type === "welcome") {
    amount = Math.min(Number(discount.value ?? 0), input.subtotal);
    if (discount.max_discount_amount) amount = Math.min(amount, Number(discount.max_discount_amount));
  } else if (type === "bogo") {
    const buyQty = Number(discount.buy_qty ?? 0);
    const freeQty = Number(discount.free_qty ?? 0);
    if (!(buyQty >= 1 && freeQty >= 1)) {
      return { ok: false, message: "این کد تخفیف تنظیم درستی ندارد؛ با پشتیبانی تماس بگیرید.", discount: 0 };
    }
    for (const item of input.itemCounts) {
      if (!isEligible(item.productId)) continue;
      const product = byId.get(item.productId);
      if (!product) continue;
      const freeUnits = Math.floor(item.qty / (buyQty + freeQty)) * freeQty;
      if (freeUnits > 0) amount += freeUnits * Number(product.price);
    }
    if (amount <= 0) {
      return {
        ok: false,
        message: `برای «بخر ${faNumber(buyQty)}، ${faNumber(freeQty)} رایگان» تعداد یکی از نان‌های مشمول باید دست‌کم ${faNumber(buyQty + freeQty)} عدد باشد.`,
        discount: 0
      };
    }
    if (discount.max_discount_amount) amount = Math.min(amount, Number(discount.max_discount_amount));
  } else if (type === "tier") {
    const tiers = discountTiers(discount);
    if (!tiers.length) {
      return { ok: false, message: "این کد تخفیف پله‌ای تنظیم درستی ندارد؛ با پشتیبانی تماس بگیرید.", discount: 0 };
    }
    for (const item of input.itemCounts) {
      if (!isEligible(item.productId)) continue;
      const product = byId.get(item.productId);
      if (!product) continue;
      let percent = 0;
      for (const tier of tiers) if (tier.minQty <= item.qty && tier.percent > percent) percent = tier.percent;
      if (percent > 0) amount += Math.round((Number(product.price) * item.qty * percent) / 100);
    }
    if (amount <= 0) {
      const first = tiers[0];
      return {
        ok: false,
        message: `برای تخفیف پله‌ای این کد، تعداد یکی از نان‌های مشمول باید دست‌کم ${faNumber(first.minQty)} عدد باشد.`,
        discount: 0
      };
    }
    if (discount.max_discount_amount) amount = Math.min(amount, Number(discount.max_discount_amount));
  } else {
    amount = Math.min(Number(discount.value ?? 0), eligibleSubtotal);
  }

  amount = Math.max(0, Math.min(amount, input.subtotal));
  const typeLabel = discountTypeLabel(type);
  const explanation = ruleText || discountTypeHint(type);

  let message: string;
  if (type === "percent" || type === "fixed") {
    message = `کد «${code}» پذیرفته شد؛ ${amount.toLocaleString("fa-IR")} تومان تخفیف.`;
  } else if (type === "free_delivery") {
    message = amount > 0
      ? `کد «${code}» پذیرفته شد؛ پیک رایگان — ${formatToman(amount, false)} تومان از هزینهٔ ارسال کم شد.`
      : `کد «${code}» پذیرفته شد؛ پیک رایگان — هزینهٔ ارسال در تسویه صفر می‌شود.`;
  } else {
    message = `کد «${code}» پذیرفته شد؛ ${ruleText} — ${formatToman(amount, false)} تومان تخفیف.`;
  }

  return {
    ok: true,
    message,
    discount: amount,
    discountId: discount.id,
    code,
    type,
    typeLabel,
    explanation
  };
}
