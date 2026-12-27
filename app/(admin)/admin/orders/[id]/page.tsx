import Link from "next/link";
import { notFound } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import { formatJalali } from "@/lib/jalali";
import { formatToman } from "@/lib/money";
import OrderActions from "@/components/admin/OrderActions";
import { discountTypeLabel } from "@/lib/discount-types";

export const dynamic = "force-dynamic";
export const metadata = { title: "جزئیات سفارش | پنل مدیریت نان تارت" };

const statusLabels: Record<string, string> = {
  new: "جدید", confirmed: "تأییدشده", baking: "در حال پخت", ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال", delivered: "تحویل‌شده", cancelled: "لغوشده", returned: "برگشتی"
};
const paymentLabels: Record<string, string> = {
  pending: "در انتظار پرداخت", paid: "پرداخت‌شده", failed: "ناموفق", refunded: "برگشت‌خورده", partially_refunded: "برگشت جزئی"
};
const methodLabels: Record<string, string> = {
  online: "آنلاین",
  cash_on_delivery: "پرداخت در محل",
  card_to_card: "کارت‌به‌کارت",
  bank_transfer: "حواله / واریز بانکی",
  wholesale_credit: "اعتباری عمده"
};

export default async function OrderDetailPage({ params }: { params: { id: string } }) {
  await requireAdmin("accountant");
  const supabase = getSupabaseAdmin();
  if (!supabase) notFound();

  const { data: order } = await supabase.from("orders").select("*").eq("id", params.id).maybeSingle();
  if (!order) notFound();

  const [items, history, couriersResult] = await Promise.all([
    supabase.from("order_items").select("*").eq("order_id", params.id).order("id"),
    supabase
      .from("order_status_history")
      .select("id, from_status, to_status, note, created_at, admin_users(full_name)")
      .eq("order_id", params.id)
      .order("created_at"),
    supabase.from("delivery_persons").select("id, full_name, is_active").order("full_name")
  ]);
  const allCouriers = ((couriersResult.data ?? []) as any[]).map((row) => ({
    id: String(row.id),
    fullName: String(row.full_name ?? ""),
    isActive: row.is_active !== false
  }));
  const activeCouriers = allCouriers.filter((courier) => courier.isActive).map((courier) => ({ id: courier.id, fullName: courier.fullName }));
  const assignedCourier = allCouriers.find((courier) => courier.id === String(order.delivery_person_id ?? "")) ?? null;
  // رسید از دیسک سرور و از مسیر احراز هویت‌شده سرو می‌شود (نه باکت عمومی).
  const receiptUrl = order.receipt_path ? `/api/receipts/${order.receipt_path}` : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/orders" className="text-xs font-bold text-tart-red-dark">← همهٔ سفارش‌ها</Link>
          <h1 dir="ltr" className="mt-1 text-left font-latin text-2xl font-extrabold">{order.order_number}</h1>
        </div>
        <div className="flex gap-2 text-xs font-bold">
          <span className={`rounded-full px-3 py-1.5 ${order.status === "cancelled" ? "bg-tart-red/10 text-tart-red-dark" : order.status === "delivered" ? "bg-tart-green/10 text-tart-green" : "bg-tart-gold/15 text-tart-brown"}`}>
            {statusLabels[order.status] ?? order.status}
          </span>
          <span className={`rounded-full px-3 py-1.5 ${order.payment_status === "paid" ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/6 text-tart-muted"}`}>
            {paymentLabels[order.payment_status] ?? order.payment_status}
          </span>
          {order.source === "phone" && (
            <span className="rounded-full bg-tart-gold/15 px-3 py-1.5 text-tart-brown">منبع: تلفنی</span>
          )}
          {order.source === "subscription" && (
            <span className="rounded-full bg-tart-green/10 px-3 py-1.5 text-tart-green">منبع: اشتراک نان</span>
          )}
          {order.is_gift && (
            <span className="rounded-full bg-tart-gold/25 px-3 py-1.5 text-tart-brown">هدیه</span>
          )}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-3" data-print-area>
        <div className="space-y-5 lg:col-span-2">
          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 className="mb-3 text-base font-extrabold">اقلام سفارش</h2>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
                  <th className="p-2 text-right font-bold">محصول</th>
                  <th className="p-2 text-right font-bold">تعداد</th>
                  <th className="p-2 text-right font-bold">قیمت واحد</th>
                  <th className="p-2 text-right font-bold">جمع</th>
                </tr>
              </thead>
              <tbody>
                {(items.data ?? []).map((item: any) => (
                  <tr key={item.id} className="border-b border-tart-charcoal/4">
                    <td className="p-2">
                      {item.product_name}
                      {item.product_weight && <span className="mr-1 font-nums text-[10px] text-tart-muted">({item.product_weight} گرم)</span>}
                      {item.health_id && <span className="mr-1 rounded-full bg-tart-green/10 px-2 py-0.5 text-[9px] text-tart-green">شناسهٔ بهداشتی</span>}
                      {item.notes && <span className="block text-[10px] text-tart-muted">{item.notes}</span>}
                    </td>
                    <td className="p-2 font-nums">{item.quantity.toLocaleString("fa-IR")}</td>
                    <td className="p-2 font-nums text-xs">{formatToman(item.unit_price, false)}</td>
                    <td className="p-2 font-nums text-xs">{formatToman(item.line_total, false)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 space-y-1.5 border-t border-tart-charcoal/8 pt-3 text-sm">
              <div className="flex justify-between"><span className="text-tart-muted">جمع اقلام</span><span className="font-nums">{formatToman(order.subtotal, false)}</span></div>
              {order.shipping_cost > 0 && <div className="flex justify-between"><span className="text-tart-muted">هزینهٔ ارسال</span><span className="font-nums">{formatToman(order.shipping_cost, false)}</span></div>}
              {order.discount_amount > 0 && (
                <div className="flex justify-between text-tart-green">
                  <span>تخفیف {order.discount_code ? `(${order.discount_code}${order.discount_type ? ` — ${discountTypeLabel(order.discount_type)}` : ""})` : ""}</span>
                  <span className="font-nums">− {formatToman(order.discount_amount, false)}</span>
                </div>
              )}
              {order.referral_discount_amount > 0 && (
                <div className="flex justify-between text-tart-green">
                  <span>تخفیف معرفی دوستان {order.referral_code ? `(${order.referral_code})` : ""}</span>
                  <span className="font-nums">− {formatToman(order.referral_discount_amount, false)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-tart-charcoal/8 pt-2 text-base font-extrabold">
                <span>مبلغ نهایی</span>
                <span className="font-nums text-tart-red">{formatToman(order.total)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 className="mb-3 text-base font-extrabold">خط زمانی وضعیت</h2>
            <ol className="space-y-3">
              <li className="flex items-center gap-3 text-sm">
                <span className="h-2.5 w-2.5 rounded-full bg-tart-gold" />
                <span className="font-nums text-xs text-tart-muted">{formatJalali(order.created_at, true)}</span>
                <strong>ثبت سفارش — «جدید»</strong>
              </li>
              {(history.data ?? []).map((entry: any) => (
                <li key={entry.id} className="flex flex-wrap items-center gap-3 text-sm">
                  <span className={`h-2.5 w-2.5 rounded-full ${entry.to_status === "cancelled" ? "bg-tart-red" : "bg-tart-green"}`} />
                  <span className="font-nums text-xs text-tart-muted">{formatJalali(entry.created_at, true)}</span>
                  <strong>
                    {entry.from_status ? `${statusLabels[entry.from_status] ?? entry.from_status} → ` : ""}
                    {statusLabels[entry.to_status] ?? entry.to_status}
                  </strong>
                  <span className="text-xs text-tart-muted">{entry.admin_users?.full_name ?? ""}</span>
                  {entry.note && <span className="text-xs">— {entry.note}</span>}
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="space-y-5">
          <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
            <h2 className="mb-3 text-base font-extrabold">مشتری و تحویل</h2>
            <ul className="space-y-2 text-sm leading-7">
              <li><strong>{order.customer_name}</strong></li>
              <li><a href={`tel:${order.customer_phone}`} dir="ltr" className="font-nums font-bold text-tart-red-dark">{order.customer_phone}</a></li>
              <li>
                {order.delivery_method === "pickup" ? (
                  <>تحویل حضوری از مجتمع</>
                ) : (
                  <>ارسال با پیک — {order.delivery_address ?? "بدون نشانی"}</>
                )}
              </li>
              <li className="text-xs text-tart-muted">بازه: {order.delivery_time_slot ?? "—"} · {order.delivery_date ? formatJalali(order.delivery_date, true) : "—"}</li>
              {order.customer_notes && <li className="rounded-xl bg-tart-cream p-2.5 text-xs">یادداشت مشتری: {order.customer_notes}</li>}
              {order.is_gift && (
                <li className="rounded-xl bg-tart-gold/12 p-3 text-xs leading-6">
                  <strong className="text-tart-brown">سفارش هدیه</strong>
                  <p className="mt-1">گیرنده: <strong>{order.gift_recipient_name ?? "—"}</strong> · <a href={`tel:${order.gift_recipient_phone ?? ""}`} dir="ltr" className="font-nums">{order.gift_recipient_phone ?? "—"}</a></p>
                  {order.gift_message && <p className="mt-1">پیام کارت: «{order.gift_message}»</p>}
                </li>
              )}
              {order.cancellation_reason && <li className="rounded-xl bg-tart-red/8 p-2.5 text-xs text-tart-red-dark">دلیل لغو: {order.cancellation_reason}</li>}
              {order.delivery_failed_reason && (
                <li className="rounded-xl bg-tart-red/8 p-2.5 text-xs leading-6 text-tart-red-dark">
                  تحویل ناموفق پیک: <strong>{order.delivery_failed_reason}</strong>
                  {order.delivery_failed_at ? ` · ${formatJalali(order.delivery_failed_at, true)}` : ""}
                  {order.delivery_proof_note ? ` — ${order.delivery_proof_note}` : ""}
                </li>
              )}
              {(order.delivery_recipient_name || order.delivery_proof_path) && (
                <li className="rounded-xl bg-tart-green/8 p-2.5 text-xs leading-6 text-tart-green">
                  {order.delivery_recipient_name ? <>تحویل به <strong>{order.delivery_recipient_name}</strong></> : "تحویل‌شده"}
                  {order.delivery_proof_note ? ` — ${order.delivery_proof_note}` : ""}
                  {order.delivery_proof_path ? (
                    <>
                      {" · "}
                      <a href={`/api/delivery-proof/${order.id}`} target="_blank" rel="noreferrer" className="font-bold underline underline-offset-2">
                        دیدن عکس تحویل
                      </a>
                    </>
                  ) : null}
                </li>
              )}
              <li className="text-xs text-tart-muted">
                روش پرداخت: {methodLabels[order.payment_method] ?? order.payment_method}
                {order.payment_method === "online" && order.payment_authority?.startsWith?.("TEST-") && (
                  <span className="mr-2 rounded-full bg-tart-gold/20 px-2 py-0.5 text-[10px] font-bold text-tart-brown">پرداخت آزمایشی</span>
                )}
              </li>
              {order.is_wholesale && (
                <li className="text-xs leading-6 text-tart-muted">
                  فاکتور عمده · سررسید:{" "}
                  <strong className="text-tart-charcoal">
                    {order.wholesale_due_at ? formatJalali(order.wholesale_due_at, true) : "—"}
                  </strong>
                  {order.payment_status !== "paid" && order.wholesale_due_at && new Date(order.wholesale_due_at).getTime() < Date.now() && (
                    <span className="mr-2 rounded-full bg-tart-red/10 px-2 py-0.5 text-[10px] font-bold text-tart-red-dark">سررسید گذشته</span>
                  )}
                </li>
              )}
              <li className="text-xs text-tart-muted">منبع سفارش: {order.source === "phone" ? "تلفنی (ثبت در پنل مدیریت)" : order.source === "subscription" ? "اشتراک نان" : "وب‌سایت"}</li>
              {order.payment_ref && <li dir="ltr" className="font-nums text-xs">پیگیری: {order.payment_ref}</li>}
            </ul>
          </div>

          <OrderActions
            orderId={order.id}
            status={order.status}
            paymentStatus={order.payment_status}
            paymentMethod={order.payment_method}
            canRefund={order.payment_status === "paid" && order.payment_method === "online" && order.payment_gateway === "zarinpal" && Boolean(order.payment_authority)}
            receiptStatus={order.receipt_status}
            receiptReviewNote={order.receipt_review_note}
            receiptUrl={receiptUrl}
            adminNotes={order.admin_notes}
            orderNumber={order.order_number}
            total={Number(order.total) || 0}
            hasCustomerAccount={Boolean(order.customer_id)}
            deliveryMethod={order.delivery_method}
            couriers={activeCouriers}
            assignedCourierId={order.delivery_person_id ? String(order.delivery_person_id) : null}
            assignedCourierName={assignedCourier?.fullName ?? null}
          />
        </div>
      </div>
    </div>
  );
}
