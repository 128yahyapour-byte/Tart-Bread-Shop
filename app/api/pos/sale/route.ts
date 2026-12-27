import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { hasAdminPermission } from "@/lib/auth/permissions";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { validateDiscount } from "@/lib/discount";
import { normalizePhone } from "@/lib/auth/otp";
import { toJalali, formatJalali } from "@/lib/jalali";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const itemSchema = z.object({
  productId: z.string().min(1, "شناسهٔ نان معتبر نیست."),
  qty: z.number().int().min(1, "تعداد باید حداقل ۱ باشد.").max(99, "تعداد حداکثر ۹۹ است."),
  customPrice: z.number().int().optional().nullable()
});

const bodySchema = z.object({
  items: z.array(itemSchema).min(1, "سبد فروش حضوری خالی است؛ حداقل یک نان انتخاب کنید."),
  paymentMethod: z.enum(["cash", "card", "online"]),
  customerName: z.string().trim().max(80).optional().or(z.literal("")),
  customerPhone: z.string().trim().max(20).optional().or(z.literal("")),
  note: z.string().trim().max(300).optional().or(z.literal("")),
  discountCode: z.string().trim().max(40).optional().or(z.literal("")),
  manualDiscount: z.number().int().min(0).max(100000000).optional(),
  idempotencyKey: z.string().uuid().optional()
});

/**
 * ثبت فروش حضوری: قیمت‌ها، موجودی روزانه و شیفت باز در تابع تراکنشی پایگاه‌داده
 * دوباره بررسی می‌شوند. تخفیف کد با همان قواعد فروشگاه و تخفیف دستی فقط با مجوز
 * «تخفیف دستی» اعمال می‌شود.
 */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff", "pos.sell");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  const input = parsed.data;

  if (input.manualDiscount && input.manualDiscount > 0 && !hasAdminPermission(guard.admin, "pos.discount")) {
    return NextResponse.json({ ok: false, message: "اعمال تخفیف دستی در صندوق نیاز به مجوز مدیر دارد." }, { status: 403 });
  }

  const customerPhone = input.customerPhone ? normalizePhone(input.customerPhone) : "";

  const productIds = [...new Set(input.items.map((item) => item.productId))];
  if (productIds.length !== input.items.length) {
    return NextResponse.json({ ok: false, message: "هر نان فقط یک بار در سبد فروش حضوری می‌آید." }, { status: 400 });
  }
  const { data: products, error: productsError } = await supabase
    .from("products")
    .select("id, name, price")
    .in("id", productIds);
  if (productsError) return NextResponse.json({ ok: false, message: "خواندن قیمت نان‌ها انجام نشد." }, { status: 503 });
  const priceById = new Map(((products ?? []) as { id: string; name: string; price: number }[]).map((row) => [row.id, row]));
  let subtotal = 0;
  for (const item of input.items) {
    const product = priceById.get(item.productId);
    if (!product) return NextResponse.json({ ok: false, message: "یکی از نان‌های انتخاب‌شده پیدا نشد؛ سبد را به‌روز کنید." }, { status: 409 });
    const price = Number(product.price) || 0;
    const unitPrice = price > 0 ? price : Number(item.customPrice) || 0;
    if (unitPrice < 1000) {
      return NextResponse.json({ ok: false, message: `برای «${product.name}» قیمت روز را وارد کنید (حداقل ۱٬۰۰۰ تومان).` }, { status: 400 });
    }
    subtotal += unitPrice * item.qty;
  }

  let discountAmount = 0;
  let discountCode: string | null = null;
  let discountId: string | null = null;
  const code = (input.discountCode ?? "").trim();
  if (code) {
    const result = await validateDiscount(
      {
        code,
        subtotal,
        itemCounts: input.items.map((item) => ({ productId: item.productId, qty: item.qty })),
        customer: { id: "", isVip: true, hasOrderedBefore: false, isNew: true }
      },
      supabase
    );
    if (!result.ok) return NextResponse.json({ ok: false, message: result.message }, { status: 400 });
    discountAmount = result.discount;
    discountCode = result.code ?? code.toUpperCase();
    discountId = result.discountId ?? null;
  } else if (input.manualDiscount && input.manualDiscount > 0) {
    discountAmount = Math.min(input.manualDiscount, subtotal);
  }

  const paymentMethod = input.paymentMethod === "cash" ? "cash_on_delivery" : input.paymentMethod === "card" ? "card_to_card" : "online";
  const jalaliYear = toJalali(new Date()).jy;
  const payload = {
    payment_method: paymentMethod,
    payment_status: "paid",
    customer_name: input.customerName || "مشتری حضوری",
    customer_phone: customerPhone,
    note: input.note || "",
    discount_amount: discountAmount,
    discount_code: discountCode ?? "",
    discount_id: discountId ?? "",
    idempotency_key: input.idempotencyKey ?? ""
  };

  const { data, error } = await supabase.rpc("create_pos_sale", {
    p_payload: payload,
    p_items: input.items.map((item) => ({
      productId: item.productId,
      qty: item.qty,
      customPrice: item.customPrice ?? null
    })),
    p_jalali_year: jalaliYear
  });
  if (error) {
    if (/duplicate key|idempotency/i.test(error.message ?? "")) {
      return NextResponse.json({ ok: false, message: "این فروش قبلاً ثبت شده است؛ فهرست فروش‌های امروز را ببینید." }, { status: 409 });
    }
    if (/does not exist|function/i.test(error.message ?? "")) {
      return NextResponse.json({ ok: false, message: "تابع ثبت فروش حضوری در پایگاه‌داده پیدا نشد؛ اجرای مهاجرت صندوق را بررسی کنید." }, { status: 503 });
    }
    return NextResponse.json({ ok: false, message: "ثبت فروش حضوری انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }
  const result = (data ?? {}) as {
    ok?: boolean;
    message?: string;
    orderId?: string;
    orderNumber?: string;
    subtotal?: number;
    discount?: number;
    total?: number;
    paymentStatus?: string;
    createdAt?: string;
  };
  if (!result.ok) {
    return NextResponse.json({ ok: false, message: result.message ?? "ثبت فروش حضوری انجام نشد." }, { status: 400 });
  }

  await logAdminAction(
    guard.admin.id,
    "pos_create_sale",
    "order",
    result.orderId ?? null,
    null,
    {
      order_number: result.orderNumber,
      total: result.total,
      discount: result.discount,
      payment_method: paymentMethod,
      items: input.items.length
    },
    requestMeta(request)
  );

  const createdAt = String(result.createdAt ?? new Date().toISOString());
  return NextResponse.json({
    ok: true,
    message: `فروش حضوری «${result.orderNumber}» ثبت شد.`,
    sale: {
      id: result.orderId,
      orderNumber: result.orderNumber,
      subtotal: Number(result.subtotal) || 0,
      discountAmount: Number(result.discount) || 0,
      total: Number(result.total) || 0,
      paymentMethod,
      paymentStatus: String(result.paymentStatus ?? "paid"),
      createdAt,
      createdAtLabel: formatJalali(new Date(createdAt), true),
      customerName: payload.customer_name,
      customerPhone: payload.customer_phone,
      items: input.items.map((item) => {
        const product = priceById.get(item.productId);
        const dbPrice = Number(product?.price) || 0;
        const unitPrice = dbPrice > 0 ? dbPrice : Number(item.customPrice) || 0;
        return {
          name: product?.name ?? "نان",
          quantity: item.qty,
          unitPrice,
          lineTotal: unitPrice * item.qty
        };
      })
    }
  });
}
