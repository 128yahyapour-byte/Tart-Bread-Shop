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
export const metadata = { title: "پیگیری سفارش | نان تارت کاشمر", robots: { index: false } };

export default async function OrderTrackingPage({
  params,
  searchParams
}: {
  params: { orderNumber: string };
  searchParams: { new?: string; payment?: string };
}) {
  const orderNumber = params.orderNumber;
  const supabase = getSupabaseAdmin();
  const token = cookies().get(`tart_track_${orderNumber}`)?.value;
  const session = await getCustomerSession();
  let order: any = null;

  if (supabase) {
    let query = supabase
      .from("orders")
      .select("id, order_number, delivery_method, delivery_address, delivery_city, delivery_zone_id, delivery_time_slot, delivery_date, payment_method, payment_status, receipt_status, receipt_review_note, status, subtotal, shipping_cost, discount_amount, discount_code, discount_type, referral_discount_amount, referral_code, total, cancellation_reason, created_at, estimated_ready_at")
      .eq("order_number", orderNumber);
    if (session) {
      query = query.eq("customer_id", session.customer.id);
    } else if (token) {
      query = query.eq("tracking_token_hash", createHash("sha256").update(token).digest("hex"));
    } else {
      query = query.eq("tracking_token_hash", "");
    }
    const { data } = await query.maybeSingle();
    if (data) {
      const [itemsResult, historyResult] = await Promise.all([
        supabase.from("order_items").select("product_name, quantity, unit_price, line_total").eq("order_id", data.id).order("product_name"),
        supabase.from("order_status_history").select("to_status, note, created_at").eq("order_id", data.id).order("created_at")
      ]);
      if (!itemsResult.error && !historyResult.error) {
        order = { ...data, items: itemsResult.data ?? [], history: historyResult.data ?? [], eta: computeOrderEta(data) };
      }
    }
  }

  let cardPaymentDetails = getCardPaymentDetails(null);
  if (supabase) {
    const { data: paymentSetting } = await supabase.from("settings").select("value").eq("key", "payment").maybeSingle();
    cardPaymentDetails = getCardPaymentDetails(paymentSetting?.value);
  }
  const whatsappUrl = await getWhatsAppUrl(`سلام، دربارهٔ سفارش ${orderNumber} پیگیری دارم.`);
  return (
    <OrderTrackingClient
      orderNumber={orderNumber}
      initialOrder={order}
      justCreated={searchParams.new === "1"}
      paymentResult={searchParams.payment === "success" || searchParams.payment === "failed" ? searchParams.payment : undefined}
      whatsappUrl={whatsappUrl}
      cardPaymentDetails={cardPaymentDetails}
      today={tehranToday()}
    />
  );
}
