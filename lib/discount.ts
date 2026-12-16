import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface DiscountCheckInput {
  code: string;
  subtotal: number;
  itemCounts: { productId: string; qty: number }[];
  customer?: { id: string; isVip: boolean; hasOrderedBefore: boolean; isNew: boolean } | null;
}

export interface DiscountCheckResult {
  ok: boolean;
  message: string;
  discount: number;
  discountId?: string;
  code?: string;
}

/**
 * اعتبارسنجی کامل کد تخفیف: وجود، فعال‌بودن، انقضا، سقف کل مصرف، سقف مصرف هر
 * مشتری، حداقل مبلغ سفارش، فقط اولین سفارش، فقط مشتریان جدید، فقط ویژه‌ها و
 * محدودیت محصول/دسته.
 */
export async function validateDiscount(
  input: DiscountCheckInput,
  client?: SupabaseClient | null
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
  let eligibleSubtotal = input.subtotal;
  if (discount.applies_to && discount.applies_to !== "all") {
    const ids = discount.applies_to_ids ?? [];
    const { data: products } = await supabase
      .from("products")
      .select("id, category_id, price")
      .in("id", input.itemCounts.map((item) => item.productId));
    const byId = new Map((products ?? []).map((product) => [product.id, product]));
    eligibleSubtotal = input.itemCounts.reduce((sum, item) => {
      const product = byId.get(item.productId);
      const eligible = product && (discount.applies_to === "product"
        ? ids.includes(product.id)
        : ids.includes(product.category_id));
      return eligible && product ? sum + Number(product.price) * item.qty : sum;
    }, 0);
    if (eligibleSubtotal === 0) {
      return { ok: false, message: "این کد فقط برای محصولات خاصی اعتبار دارد.", discount: 0 };
    }
  }

  let amount = 0;
  if (discount.type === "percent") {
    amount = Math.round((eligibleSubtotal * Number(discount.value)) / 100);
    if (discount.max_discount_amount) amount = Math.min(amount, discount.max_discount_amount);
  } else {
    amount = Math.min(Number(discount.value), eligibleSubtotal);
  }
  return {
    ok: true,
    message: `کد «${code}» پذیرفته شد؛ ${amount.toLocaleString("fa-IR")} تومان تخفیف.`,
    discount: amount,
    discountId: discount.id,
    code
  };
}
