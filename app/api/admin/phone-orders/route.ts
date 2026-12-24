import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { normalizePhone, isValidPhone } from "@/lib/auth/otp";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { toJalali } from "@/lib/jalali";
import { tehranToday } from "@/lib/admin/tehran";
import { DELIVERY_SLOTS } from "@/lib/delivery-slots";
import { checkoutMessage } from "@/lib/order";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  customer: z.object({
    name: z.string().trim().min(2, "نام و نام خانوادگی را وارد کنید.").max(255, "نام و نام خانوادگی طولانی است."),
    phone: z.string().refine((value) => isValidPhone(normalizePhone(value)), "شمارهٔ موبایل معتبر نیست.")
  }),
  items: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).min(1, "حداقل یک محصول انتخاب کنید.").max(50),
  delivery: z.object({
    method: z.enum(["pickup", "courier"]),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "روز تحویل معتبر نیست."),
    slot: z.enum(DELIVERY_SLOTS),
    zoneId: z.string().uuid().optional().or(z.literal("")),
    address: z.string().trim().max(2000).optional().or(z.literal(""))
  }),
  discountCode: z.string().trim().max(50).optional().or(z.literal("")),
  paymentMethod: z.enum(["card_to_card", "cash_on_delivery"])
});

/** ثبت سفارش تلفنی از پنل مدیریت؛ از همان مسیر و تابع تراکنشی تسویهٔ فروشگاه استفاده می‌کند. */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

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
  if (input.delivery.date < tehranToday()) {
    return NextResponse.json({ ok: false, message: "روز تحویل گذشته است؛ روز دیگری انتخاب کنید." }, { status: 400 });
  }
  if (input.delivery.method === "courier" && !input.delivery.zoneId) {
    return NextResponse.json({ ok: false, message: "محدودهٔ ارسال را انتخاب کنید." }, { status: 400 });
  }
  if (input.delivery.method === "courier" && (input.delivery.address ?? "").trim().length < 10) {
    return NextResponse.json({ ok: false, message: "نشانی کامل تحویل را وارد کنید." }, { status: 400 });
  }

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    const qty = (quantities.get(item.productId) ?? 0) + item.qty;
    if (qty > 99) return NextResponse.json({ ok: false, message: "تعداد محصول از حد مجاز بیشتر است." }, { status: 400 });
    quantities.set(item.productId, qty);
  }

  const phone = normalizePhone(input.customer.phone);
  const { jy } = toJalali(new Date());
  const { data, error } = await supabase.rpc("create_store_order_with_rewards", {
    p_order: {
      idempotency_key: randomUUID(),
      tracking_token_hash: null,
      customer_id: null,
      customer_name: input.customer.name,
      customer_phone: phone,
      customer_email: null,
      delivery_method: input.delivery.method,
      delivery_address: input.delivery.method === "courier" ? (input.delivery.address ?? "").trim() : "",
      delivery_city: "کاشمر",
      delivery_time_slot: input.delivery.slot,
      delivery_date: input.delivery.date,
      delivery_notes: "",
      delivery_zone_id: input.delivery.method === "courier" ? input.delivery.zoneId : null,
      payment_method: input.paymentMethod,
      discount_code: input.discountCode ?? "",
      loyalty_points_to_redeem: 0,
      terms_accepted: true,
      source: "phone"
    },
    p_items: [...quantities].map(([productId, qty]) => ({ productId, qty })),
    p_jalali_year: jy
  });

  if (error || !data?.ok || !data.orderId) {
    const raw = error?.message ?? "";
    const status = raw.includes("checkout:") ? 409 : 500;
    return NextResponse.json({ ok: false, message: checkoutMessage(raw) }, { status });
  }

  await logAdminAction(
    guard.admin.id,
    "create_phone_order",
    "order",
    data.orderId,
    null,
    {
      orderNumber: data.orderNumber,
      customer_name: input.customer.name,
      customer_phone: phone,
      items: [...quantities].map(([productId, qty]) => ({ productId, qty })),
      delivery_method: input.delivery.method,
      delivery_date: input.delivery.date,
      delivery_time_slot: input.delivery.slot,
      payment_method: input.paymentMethod,
      discount_code: input.discountCode || null,
      total: data.total,
      source: "phone"
    },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    orderId: data.orderId,
    orderNumber: data.orderNumber,
    total: data.total,
    message: "سفارش تلفنی ثبت شد."
  });
}
