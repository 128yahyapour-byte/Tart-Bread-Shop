import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { formatToman } from "@/lib/money";
import { orderPaymentChip } from "@/lib/account-order-view";
import ReorderOrderButton from "@/components/cart/ReorderOrderButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "سفارش‌های من" };

const statusLabels: Record<string, string> = {
  new: "جدید",
  confirmed: "تأییدشده",
  baking: "در حال پخت",
  ready: "آمادهٔ تحویل",
  out_for_delivery: "در مسیر ارسال",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده",
  returned: "برگشتی"
};

export default async function OrdersPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/orders");
  const supabase = getSupabaseAdmin();
  const { data: orders } = supabase
    ? await supabase
        .from("orders")
        .select("id, order_number, status, total, delivery_method, delivery_date, created_at, payment_method, payment_status, receipt_status")
        .eq("customer_id", session!.customer.id)
        .order("created_at", { ascending: false })
    : { data: [] };

  return (
    <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <h2 className="text-lg font-extrabold">تاریخچهٔ سفارش‌ها</h2>
      {(orders ?? []).length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
          هنوز سفارشی ثبت نشده است. از فروشگاه نان‌های تارت را انتخاب کنید و سفارش‌تان را ثبت کنید؛ یا با ۰۵۱-۵۵۲۵۳۵۱۰ تماس بگیرید.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-tart-charcoal/6">
          {(orders ?? []).map((order: any) => {
            const paymentChip = orderPaymentChip(order);
            return (
              <li key={order.id} className="border-b border-tart-charcoal/6 py-4 last:border-0">
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <Link
                    href={`/account/orders/${encodeURIComponent(order.order_number)}`}
                    dir="ltr"
                    className="font-latin font-nums font-bold text-tart-red-dark hover:underline"
                  >
                    {order.order_number}
                  </Link>
                  <span className="rounded-full bg-tart-red/8 px-3 py-1 text-xs font-bold text-tart-red-dark">
                    {statusLabels[order.status] ?? order.status}
                  </span>
                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${paymentChip.className}`}>
                    {paymentChip.label}
                  </span>
                  <span>{order.delivery_method === "pickup" ? "تحویل حضوری" : "ارسال با پیک"}</span>
                  <span className="font-nums text-tart-muted">{formatJalali(order.created_at, true)}</span>
                  <strong className="font-nums">{formatToman(order.total)}</strong>
                  <ReorderOrderButton orderId={order.id} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
