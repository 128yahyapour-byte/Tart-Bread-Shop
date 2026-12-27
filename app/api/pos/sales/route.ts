import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { toJalali } from "@/lib/jalali";
import { hasAdminPermission } from "@/lib/auth/permissions";
import { validateDiscount } from "@/lib/discount";
import { isOnlinePaymentAvailable } from "@/lib/env";
import { initiateZarinpalPayment } from "@/lib/payments/zarinpal";
import { normalizePhone, isValidPhone } from "@/lib/auth/otp";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  idempotencyKey: z.string().uuid(),
  items: z
    .array(
      z.object({
        productId: z.string().uuid(),
        qty: z.number().int().min(1).max(99),
        customPrice: z.number().int().min(0).max(100000000).optional()
      })
    )
    .min(1, "حداقل یک نان برای فروش انتخاب کنید.")
    .max(60),
  customerName: z.string().trim().max(120).optional().or(z.literal("")),
  customerPhone: z.string().trim().max(20).optional().or(z.literal("")),
  paymentMethod: z.enum(["cash", "card", "online"]),
  discountCode: z.string().trim().max(50).optional().or(z.literal("")),
  manualDiscount: z
    .object({ kind: z.enum(["percent", "fixed"]), value: z.number().int().min(0).max(100000000) })
    .optional(),
  note: z.string().trim().max(400).optional().or(z.literal(""))
});

/** ثبت فروش حضوری با همان قواعد قیمت، موجودی، تخفیف و پرداخت */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff", "pos.sell");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  const input = parsed.data;

  if (input.paymentMethod === "online" && !isOnlinePaymentAvailable()) {
    return NextResponse.json({ ok: false, message: "درگاه پرداخت آنلاین پیکربندی نشده است؛ نقد یا کارت‌به‌کارت را انتخاب کنید." }, { status: 409 });
  }
  if (input.customerPhone && !isValidPhone(normalizePhone(input.customerPhone))) {
    return NextResponse.json({ ok: false, message: "شمارهٔ موبایل مشتری معتبر نیست؛ با ۰۹ شروع شود و ۱۱ رقم باشد." }, { status: 400 });
  }
  const quantities = new Map<string, number>();
  const customPrices = new Map<string, number>();
  for (const item of input.items) {
    if (quantities.has(item.productId)) {
      return NextResponse.json({ ok: false, message: "هر نان فقط یک بار در سبد فروش حضوری می‌آید." }, { status: 400 });
    }
    quantities.set(item.productId, item.qty);
    if (item.customPrice !== undefined) customPrices.set(item.productId, item.customPrice);
  }

  const productIds = [...quantities.keys()];
  const { data: productRows, error: productsError } = await supabase
    .from("products")
    .select("id, name, price, category_id, is_active, is_available_today")
    .in("id", productIds);
  if (productsError || !productRows) {
    return NextResponse.json({ ok: false, message: "خواندن محصول‌های سبد انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  const productMap = new Map(((productRows ?? []) as any[]).map((row) => [String(row.id), row]));
  let subtotal = 0;
  for (const [productId, qty] of quantities) {
    const product = productMap.get(productId);
    if (!product || product.is_active === false) {
      return NextResponse.json({ ok: false, message: "یکی از نان‌های سبد دیگر فعال نیست؛ سبد را به‌روز کنید." }, { status: 409 });
    }
    if (!product.is_available_today) {
      return NextResponse.json({ ok: false, message: `نان «${product.name}» امروز پخت نمی‌شود.` }, { status: 409 });
    }
    const basePrice = Number(product.price) || 0;
    const unitPrice = basePrice > 0 ? basePrice : customPrices.get(productId) ?? 0;
    if (unitPrice < 1000) {
      return NextResponse.json({ ok: false, message: `برای «${product.name}» قیمت روز را وارد کنید.` }, { status: 400 });
    }
    subtotal += unitPrice * qty;
  }

  let discountAmount = 0;
  let discountId: string | undefined;
  let discountCode: string | null = null;
  if (input.discountCode && input.discountCode.trim()) {
    const result = await validateDiscount(
      {
        code: input.discountCode,
        subtotal,
        itemCounts: [...quantities].map(([productId, qty]) => ({ productId, qty })),
        customer: null,
        delivery: { method: "pickup", zoneId: null }
      },
      supabase
    );
    if (!result.ok) return NextResponse.json({ ok: false, message: result.message }, { status: 409 });
    discountAmount = Math.min(subtotal, Math.max(0, result.discount));
    discountId = result.discountId;
    discountCode = (result.code ?? input.discountCode).trim().toUpperCase();
  } else if (input.manualDiscount) {
    if (!hasAdminPermission(guard.admin, "pos.discount")) {
      return NextResponse.json({ ok: false, message: "اعمال تخفیف دستی فقط برای مدیر و بالاتر مجاز است." }, { status: 403 });
    }
    const { kind, value } = input.manualDiscount;
    if (value <= 0) return NextResponse.json({ ok: false, message: "مقدار تخفیف دستی باید بیشتر از صفر باشد." }, { status: 400 });
    if (kind === "percent") {
      if (value > 100) return NextResponse.json({ ok: false, message: "درصد تخفیف نباید بیشتر از ۱۰۰ باشد." }, { status: 400 });
      discountAmount = Math.round((subtotal * value) / 100);
    } else {
      discountAmount = Math.min(subtotal, value);
    }
  }

  const dbPaymentMethod = input.paymentMethod === "cash" ? "cash_on_delivery" : input.paymentMethod === "card" ? "card_to_card" : "online";
  const paymentStatus = input.paymentMethod === "online" ? "pending" : "paid";
  const { jy } = toJalali(new Date());
  const pPayload = {
    idempotency_key: input.idempotencyKey,
    payment_method: dbPaymentMethod,
    payment_status: paymentStatus,
    customer_name: input.customerName || null,
    customer_phone: input.customerPhone ? normalizePhone(input.customerPhone) : "",
    discount_amount: discountAmount,
    discount_id: discountId ?? "",
    discount_code: discountCode ?? "",
    note: input.note || null
  };
  const pItems = [...quantities].map(([productId, qty]) => ({
    productId,
    qty,
    customPrice: customPrices.get(productId) ?? null
  }));

  const { data, error } = await supabase.rpc("create_pos_sale", {
    p_payload: pPayload,
    p_items: pItems,
    p_jalali_year: jy
  });
  if (error || !data?.ok || !data.orderId) {
    const raw = error?.message ?? "";
    const message = data?.message ?? "ثبت فروش حضوری انجام نشد؛ دوباره تلاش کنید.";
    const status = raw.includes("does not exist") ? 503 : 409;
    return NextResponse.json({ ok: false, message }, { status });
  }

  let paymentUrl: string | undefined;
  let warning: string | undefined;
  if (input.paymentMethod === "online") {
    const { data: order } = await supabase
      .from("orders")
      .select("id, order_number, total, customer_phone, customer_email, payment_status, payment_authority")
      .eq("id", data.orderId)
      .maybeSingle();
    if (order) {
      const payment = await initiateZarinpalPayment(supabase, order as any);
      if (payment.ok) paymentUrl = payment.paymentUrl;
      else warning = `فروش ثبت شد، اما اتصال به درگاه انجام نشد: ${payment.message}`;
    }
  }

  await logAdminAction(
    guard.admin.id,
    "create_pos_sale",
    "order",
    String(data.orderId),
    null,
    {
      orderNumber: data.orderNumber,
      items: pItems,
      payment_method: dbPaymentMethod,
      subtotal,
      discount_amount: discountAmount,
      discount_code: discountCode,
      total: data.total,
      source: "pos"
    },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    orderId: data.orderId,
    orderNumber: data.orderNumber,
    subtotal: data.subtotal,
    discount: data.discount,
    total: data.total,
    paymentMethod: dbPaymentMethod,
    paymentStatus,
    paymentUrl,
    warning,
    message: "فروش حضوری ثبت شد."
  });
}
