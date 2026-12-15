import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";

export const dynamic = "force-dynamic";
export const metadata = { title: "مشتریان | پنل مدیریت نان تارت" };

const PAGE_SIZE = 15;

export default async function AdminCustomersPage({
  searchParams
}: {
  searchParams: { q?: string; filter?: string; page?: string };
}) {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const q = (searchParams.q ?? "").trim();
  const filter = searchParams.filter ?? "";
  const page = Math.max(1, Number(searchParams.page) || 1);

  let count = 0;
  let customers: any[] = [];
  if (supabase) {
    let query = supabase
      .from("customers")
      .select("id, full_name, phone, email, is_vip, is_blocked, total_orders, total_spent, last_order_at, registered_at", { count: "exact" });
    if (q) query = query.or(`full_name.ilike.%${q}%,phone.ilike.%${q}%,email.ilike.%${q}%`);
    if (filter === "vip") query = query.eq("is_vip", true);
    if (filter === "blocked") query = query.eq("is_blocked", true);
    const from = (page - 1) * PAGE_SIZE;
    const { data, error, count: exact } = await query
      .order("registered_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (!error) {
      customers = data ?? [];
      count = exact ?? 0;
    }
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const buildUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({ q, filter, page: String(page), ...over });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    return `/admin/customers?${params.toString()}`;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold">مشتریان</h1>
        <p className="mt-1 text-sm text-tart-muted">{faNumber(count)} مشتری · صفحهٔ {faNumber(page)} از {faNumber(pages)}</p>
      </div>

      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}

      <form className="flex flex-wrap items-center gap-2 rounded-2xl border border-tart-charcoal/6 bg-white p-4">
        <input
          name="q"
          defaultValue={q}
          placeholder="جست‌وجوی نام، تلفن یا ایمیل…"
          className="min-w-56 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
        />
        <select name="filter" defaultValue={filter} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm">
          <option value="">همه</option>
          <option value="vip">مشتریان ویژه</option>
          <option value="blocked">مسدودشده‌ها</option>
        </select>
        <button type="submit" className="rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white">اعمال</button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
              <th className="p-3 text-right font-bold">مشتری</th>
              <th className="p-3 text-right font-bold">سفارش‌ها</th>
              <th className="p-3 text-right font-bold">مجموع خرید</th>
              <th className="p-3 text-right font-bold">آخرین سفارش</th>
              <th className="p-3 text-right font-bold">وضعیت</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((customer) => (
              <tr key={customer.id} className="border-b border-tart-charcoal/4 hover:bg-tart-cream/60">
                <td className="p-3">
                  <Link href={`/admin/customers/${customer.id}`} className="font-bold hover:text-tart-red">{customer.full_name}</Link>
                  <span dir="ltr" className="block font-nums text-[10px] text-tart-muted">{customer.phone}</span>
                </td>
                <td className="p-3 font-nums text-xs">{faNumber(customer.total_orders ?? 0)}</td>
                <td className="p-3 font-nums text-xs">{formatToman(customer.total_spent ?? 0, false)}</td>
                <td className="p-3 font-nums text-[11px] text-tart-muted">
                  {customer.last_order_at ? formatJalali(customer.last_order_at) : "—"}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1">
                    {customer.is_vip && <span className="rounded-full bg-tart-gold/15 px-2 py-0.5 text-[10px] font-bold text-tart-brown">ویژه</span>}
                    {customer.is_blocked && <span className="rounded-full bg-tart-red/10 px-2 py-0.5 text-[10px] font-bold text-tart-red-dark">مسدود</span>}
                    {!customer.is_vip && !customer.is_blocked && <span className="rounded-full bg-tart-green/10 px-2 py-0.5 text-[10px] font-bold text-tart-green">فعال</span>}
                  </div>
                </td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr><td colSpan={5} className="p-8 text-center text-sm text-tart-muted">مشتری‌ای با این فیلترها پیدا نشد.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && (
        <div className="flex items-center justify-center gap-2 text-xs font-bold">
          {page > 1 && <Link href={buildUrl({ page: String(page - 1) })} className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2">قبلی</Link>}
          <span className="text-tart-muted">صفحهٔ {faNumber(page)} از {faNumber(pages)}</span>
          {page < pages && <Link href={buildUrl({ page: String(page + 1) })} className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2">بعدی</Link>}
        </div>
      )}
    </div>
  );
}
