import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { toJalali } from "@/lib/jalali";
import { DELIVERY_SLOTS } from "@/lib/delivery-slots";
import { checkoutMessage } from "@/lib/order";
import { notifyOrderStatus } from "@/lib/notifications";
import { tehranToday } from "@/lib/admin/tehran";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  items: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).min(1, "حداقل یک نان انتخاب کنید.").max(50),
  slot: z.enum(DELIVERY_SLOTS),
  discountCode: z.string().trim().max(50).optional().or(z.literal("")),
  paymentMethod: z.enum(["card_to_card", "cash_on_delivery"])
});

/** شناسهٔ یکتای تلاش تأیید هر پیش‌نویس؛ تأیید دوباره همان سفارش را برمی‌گرداند. */
function draftIdempotencyKey(draftId: string): string {
  const hex = createHash("md5").update(`bread-subscription:${draftId}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const noStore = { "Cache-Control": "private, no-store" };

/**
 * تأیید یا تغییر پیش‌نویس اشتراک نان و ساخت سفارش واقعی.
 * سفارش از همان مسیر تراکنشی فروشگاه (create_store_order_with_rewards) ساخته
 * می‌شود تا موجودی روز، ظرفیت بازه، بسته‌بودن تحویل و کد تخفیف روی سرور بررسی شوند.
 */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const limit = checkRateLimit(request, "subscription-confirm", 20, 10 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد تأیید پیش‌نویس زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), ...noStore } }
    );
  }

  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "برای تأیید سفارش اشتراک ابتدا وارد حساب خود شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: draft, error: draftError } = await supabase
    .from("bread_subscription_drafts")
    .select("id, subscription_id, delivery_date, status, order_id")
    .eq("id", params.id)
    .maybeSingle();
  if (draftError) return NextResponse.json({ ok: false, message: "خواندن پیش‌نویس انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  if (!draft) return NextResponse.json({ ok: false, message: "پیش‌نویس اشتراک پیدا نشد." }, { status: 404 });

  const { data: subscription, error: subscriptionError } = await supabase
    .from("bread_subscriptions")
    .select("id, customer_id, status, cadence, delivery_method, delivery_address, delivery_zone_id")
    .eq("id", draft.subscription_id)
    .maybeSingle();
  if (subscriptionError) return NextResponse.json({ ok: false, message: "خواندن اشتراک انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  if (!subscription || subscription.customer_id !== session.customer.id) {
    return NextResponse.json({ ok: false, message: "پیش‌نویس اشتراک پیدا نشد." }, { status: 404 });
  }
  const cadenceLabel = subscription.cadence === "monthly" ? "ماهانه" : "هفتگی";

  if (draft.status === "ordered" && draft.order_id) {
    const { data: existingOrder } = await supabase.from("orders").select("order_number").eq("id", draft.order_id).maybeSingle();
    if (existingOrder?.order_number) {
      return NextResponse.json({ ok: true, reused: true, orderNumber: existingOrder.order_number }, { headers: noStore });
    }
  }
  if (draft.status !== "pending") {
    return NextResponse.json({ ok: false, message: "این پیش‌نویس دیگر قابل تأیید نیست." }, { status: 409 });
  }
  if (subscription.status === "cancelled") {
    return NextResponse.json({ ok: false, message: "اشتراک لغو شده است؛ پیش‌نویس آن قابل تأیید نیست." }, { status: 409 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error, "اقلام یا بازهٔ تحویل معتبر نیست.") }, { status: 400 });
  }
  const input = parsed.data;

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    const qty = (quantities.get(item.productId) ?? 0) + item.qty;
    if (qty > 99) return NextResponse.json({ ok: false, message: "تعداد محصول از حد مجاز بیشتر است." }, { status: 400 });
    quantities.set(item.productId, qty);
  }

  if (!draft.delivery_date) return NextResponse.json({ ok: false, message: "روز تحویل پیش‌نویس مشخص نیست." }, { status: 409 });
  if (draft.delivery_date < tehranToday()) {
    return NextResponse.json({ ok: false, message: "روز این پیش‌نویس گذشته است؛ منتظر پیش‌نویس هفتهٔ بعد بمانید." }, { status: 409 });
  }
  if (subscription.delivery_method === "courier" && !subscription.delivery_zone_id) {
    return NextResponse.json({ ok: false, message: "محدودهٔ ارسال اشتراک ثبت نشده است؛ برای ارسال با پیک با مجتمع تماس بگیرید." }, { status: 409 });
  }
  if (subscription.delivery_method === "courier" && (subscription.delivery_address ?? "").trim().length < 10) {
    return NextResponse.json({ ok: false, message: "نشانی تحویل اشتراک کامل نیست." }, { status: 409 });
  }
  if (input.paymentMethod === "cash_on_delivery" && subscription.delivery_method === "pickup") {
    return NextResponse.json({ ok: false, message: "پرداخت در محل برای تحویل حضوری فعال نیست؛ کارت‌به‌کارت را انتخاب کنید." }, { status: 422 });
  }

  const { jy } = toJalali(new Date());
  const itemsPayload = [...quantities].map(([productId, qty]) => ({ productId, qty }));
  const { data, error } = await supabase.rpc("create_store_order_with_rewards", {
    p_order: {
      idempotency_key: draftIdempotencyKey(draft.id),
      tracking_token_hash: null,
      customer_id: session.customer.id,
      customer_name: session.customer.full_name,
      customer_phone: session.customer.phone,
      customer_email: session.customer.email,
      delivery_method: subscription.delivery_method,
      delivery_address: subscription.delivery_method === "courier" ? subscription.delivery_address ?? "" : "",
      delivery_city: "کاشمر",
      delivery_time_slot: input.slot,
      delivery_date: draft.delivery_date,
      delivery_notes: `اشتراک ${cadenceLabel} نان`,
      delivery_zone_id: subscription.delivery_method === "courier" ? subscription.delivery_zone_id : null,
      payment_method: input.paymentMethod,
      discount_code: input.discountCode ?? "",
      loyalty_points_to_redeem: 0,
      terms_accepted: true,
      source: "subscription"
    },
    p_items: itemsPayload,
    p_jalali_year: jy
  });

  if (error || !data?.ok || !data.orderNumber) {
    const raw = error?.message ?? "";
    const message = raw.includes("checkout:slot_unavailable")
      ? "برای این روز و روش تحویل، هنوز ظرفیتی تعریف نشده است؛ بازه یا روش دیگری انتخاب کنید یا بعداً تلاش کنید."
      : checkoutMessage(raw);
    const status = raw.includes("checkout:") ? 409 : 500;
    return NextResponse.json({ ok: false, message }, { status, headers: noStore });
  }

  // سفارش ساخته‌شده به اشتراک و پیش‌نویس گره می‌خورد و منبع آن «اشتراک نان» می‌شود.
  await supabase.from("orders").update({ subscription_id: subscription.id, source: "subscription" }).eq("id", data.orderId);
  await supabase
    .from("order_status_history")
    .update({ note: `ثبت سفارش از اشتراک ${cadenceLabel} نان` })
    .eq("order_id", data.orderId)
    .eq("to_status", "new")
    .is("from_status", null);
  await supabase
    .from("bread_subscription_drafts")
    .update({ status: "ordered", order_id: data.orderId, items: itemsPayload })
    .eq("id", draft.id)
    .eq("status", "pending");

  if (!data.reused) {
    await notifyOrderStatus(data.orderId, "new", data.orderNumber, session.customer.phone, session.customer.email, session.customer.full_name);
  }

  return NextResponse.json(
    { ok: true, orderNumber: data.orderNumber, orderId: data.orderId, total: data.total, message: "سفارش اشتراک ثبت شد و برای پرداخت آماده است." },
    { headers: noStore }
  );
}
