import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import OrderTrackingClient from "@/components/cart/OrderTrackingClient";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getWhatsAppUrl } from "@/lib/whatsapp";
import { getCardPaymentDetails } from "@/lib/payment-details";
import { computeOrderEta } from "@/lib/order-eta";
import { tehranToday } from "@/lib/admin/tehran";

export const dynamic = "force-dynamic";
export const metadata = { title: "پیگیری سفارش", robots: { index: false } };

export default async function OrderTrackingPage({
  params,
  searchParams
}: {
  params: { orderNumber: string };
  searchParams: { new?: string; payment?: string; gift?: string };
}) {
  const orderNumber = params.orderNumber;
  const supabase = getSupabaseAdmin();
  const token = cookies().get(`tart_track_${orderNumber}`)?.value;
  const session = await getCustomerSession();
  const giftCode = (searchParams.gift ?? "").trim().toUpperCase();
  const giftHash = giftCode ? createHash("sha256").update(giftCode).digest("hex") : null;
  const orderSelect =
    "id, customer_id, order_number, delivery_method, delivery_address, delivery_city, delivery_zone_id, delivery_time_slot, delivery_date, payment_method, payment_status, payment_authority, receipt_status, receipt_review_note, status, subtotal, shipping_cost, discount_amount, discount_code, discount_type, referral_discount_amount, referral_code, total, cancellation_reason, created_at, estimated_ready_at, is_gift, gift_recipient_name, gift_recipient_phone, gift_message";
  let order: any = null;

  if (supabase) {
    /* دسترسی: خریدار عضو، کوکی خریدار، یا کد پیگیری هدیه‌ای که با پیامک به گیرنده رسیده است */
    if (session) {
      const { data } = await supabase.from("orders").select(orderSelect).eq("order_number", orderNumber).eq("customer_id", session.customer.id).maybeSingle();
      order = data ?? null;
    }
    if (!order && token) {
      const { data } = await supabase
        .from("orders")
        .select(orderSelect)
        .eq("order_number", orderNumber)
        .eq("tracking_token_hash", createHash("sha256").update(token).digest("hex"))
        .maybeSingle();
      order = data ?? null;
    }
    if (!order && giftHash) {
      const { data } = await supabase
        .from("orders")
        .select(orderSelect)
        .eq("order_number", orderNumber)
        .eq("is_gift", true)
        .eq("gift_access_code_hash", giftHash)
        .maybeSingle();
      order = data ?? null;
    }
    if (order) {
      const [itemsResult, historyResult] = await Promise.all([
        supabase.from("order_items").select("product_name, quantity, unit_price, line_total").eq("order_id", order.id).order("product_name"),
        supabase.from("order_status_history").select("to_status, note, created_at").eq("order_id", order.id).order("created_at")
      ]);
      if (!itemsResult.error && !historyResult.error) {
        order = { ...order, items: itemsResult.data ?? [], history: historyResult.data ?? [], eta: computeOrderEta(order) };
      }
    }
  }

  let cardPaymentDetails = getCardPaymentDetails(null);
  if (supabase) {
    const { data: paymentSetting } = await supabase.from("settings").select("value").eq("key", "payment").maybeSingle();
    cardPaymentDetails = getCardPaymentDetails(paymentSetting?.value);
  }
  const whatsappUrl = await getWhatsAppUrl(`سلام، دربارهٔ سفارش ${orderNumber} پیگیری دارم.`);
  const viewerIsGiftRecipient = Boolean(giftHash && order && !session);
  /* لغو فقط برای خریدار عضو؛ گیرندهٔ هدیه و دارندهٔ کد پیگیری گمشده حق لغو ندارند */
  const isOrderOwner = Boolean(session && order && order.customer_id === session.customer.id);
  return (
    <OrderTrackingClient
      orderNumber={orderNumber}
      initialOrder={order}
      justCreated={searchParams.new === "1"}
      paymentResult={searchParams.payment === "success" || searchParams.payment === "failed" ? searchParams.payment : undefined}
      whatsappUrl={whatsappUrl}
      cardPaymentDetails={cardPaymentDetails}
      today={tehranToday()}
      viewerIsGiftRecipient={viewerIsGiftRecipient}
      canCancelOrder={isOrderOwner}
      giftCode={giftHash ? giftCode : ""}
    />
  );
}
