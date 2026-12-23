import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { formatToman } from "@/lib/money";
import { isOnlinePaymentAvailable } from "@/lib/env";
import WalletTopupForm from "@/components/account/WalletTopupForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "کیف پول", robots: { index: false } };

const entryLabels: Record<string, string> = {
  charge: "شارژ",
  refund: "بازگشت وجه",
  redeem_return: "بازگشت مصرف",
  referral_reward: "پاداش معرفی",
  redeem: "مصرف در سفارش"
};

export default async function WalletPage({ searchParams }: { searchParams?: { topup?: string } }) {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/wallet");
  const supabase = getSupabaseAdmin();
  const [{ data: customer }, { data: transactions }] = supabase
    ? await Promise.all([
        (async () => {
          /* تا migration کیف پول اعمال نشده باشد، بدون ستون کیف پول ادامه بده */
          const primary = await supabase.from("customers").select("wallet_balance").eq("id", session!.customer.id).maybeSingle();
          if (primary.data) return primary;
          return supabase.from("customers").select("id").eq("id", session!.customer.id).maybeSingle();
        })(),
        (async () => {
          /* دفتر کیف پول تا اعمال migration خالی درنظر گرفته می‌شود */
          const rows = await supabase
            .from("customer_wallet_transactions")
            .select("id, order_id, entry_type, amount, description, created_at")
            .eq("customer_id", session!.customer.id)
            .order("created_at", { ascending: false })
            .limit(50);
          return { data: rows.data ?? [] };
        })()
      ])
    : [{ data: null }, { data: [] }];
  const balance = Number(customer?.wallet_balance ?? 0);
  const rows = transactions ?? [];
  const orderIds = [...new Set(rows.map((row: any) => row.order_id).filter(Boolean))] as string[];
  const { data: relatedOrders } = orderIds.length && supabase
    ? await supabase.from("orders").select("id, order_number").in("id", orderIds)
    : { data: [] };
  const orderNumbers = new Map<string, string>((relatedOrders ?? []).map((order: any) => [order.id, order.order_number]));
  const topupResult = searchParams?.topup === "success" ? "success" : searchParams?.topup === "failed" ? "failed" : null;

  return (
    <div className="space-y-5">
      {topupResult && (
        <p
          role={topupResult === "success" ? "status" : "alert"}
          className={`rounded-2xl px-4 py-3 text-sm leading-7 ${topupResult === "success" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
        >
          {topupResult === "success"
            ? "کیف پول شما با موفقیت شارژ شد؛ ماندهٔ تازه در همین صفحه دیده می‌شود."
            : "شارژ کیف پول انجام نشد یا از درگاه برگشت داده شد؛ می‌توانید دوباره تلاش کنید."}
        </p>
      )}

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-lg font-extrabold">کیف پول</h2>
        <p className="mt-1 text-xs leading-6 text-tart-muted">
          اعتبار شما از بازگشت وجه سفارش‌ها، پاداش معرفی دوستان و شارژ دستی مدیر پر می‌شود و در تسویه — تمام یا بخشی از آن — کنار امتیاز و تخفیف مصرف می‌شود.
        </p>
        <div className="mt-4 rounded-2xl bg-tart-cream p-5 text-center">
          <span className="block text-xs text-tart-muted">ماندهٔ کیف پول</span>
          <strong className="mt-1 block font-nums text-3xl font-extrabold text-tart-red-dark">{formatToman(balance, false)} تومان</strong>
        </div>
        <Link href="/products" className="mt-4 inline-flex rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark">
          نان‌های امروز را ببینید
        </Link>
      </div>

      <WalletTopupForm available={isOnlinePaymentAvailable()} />

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-lg font-extrabold">دفتر تراکنش‌ها</h2>
        {rows.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
            هنوز تراکنشی در کیف پول شما ثبت نشده است.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-tart-charcoal/6 text-sm">
            {rows.map((row: any) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <strong className="block text-xs">{row.description}</strong>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-tart-muted">
                    <span className="rounded-full bg-tart-cream px-2 py-0.5 font-bold text-tart-brown">
                      {entryLabels[row.entry_type] ?? row.entry_type}
                    </span>
                    <span>{formatJalali(row.created_at, true)}</span>
                    {row.order_id && (
                      <Link href={`/orders/${orderNumbers.get(row.order_id) ?? ""}`} dir="ltr" className="font-latin font-bold text-tart-red-dark">
                        {orderNumbers.get(row.order_id) ?? "سفارش"}
                      </Link>
                    )}
                  </div>
                </div>
                <strong dir="ltr" className={`font-nums ${row.amount > 0 ? "text-tart-green" : "text-tart-red-dark"}`}>
                  {row.amount > 0 ? "+" : "−"}{formatToman(Math.abs(Number(row.amount)), false)}
                </strong>
              </li>
            ))}
          </ul>
        )}
        {rows.length > 0 && <p className="mt-3 text-[10px] text-tart-muted">۵۰ تراکنش اخیر کیف پول</p>}
      </div>
    </div>
  );
}
