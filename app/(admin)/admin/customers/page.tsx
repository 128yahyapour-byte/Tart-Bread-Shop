import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { formatJalali } from "@/lib/jalali";
import { formatToman, faNumber } from "@/lib/money";
import { dayEndISO, dayStartISO, tehranToday } from "@/lib/admin/tehran";
import AdminPagination from "@/components/admin/AdminPagination";
import AdminResponsiveTable from "@/components/admin/AdminResponsiveTable";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import PhoneActions from "@/components/admin/PhoneActions";
import FilterViewTools, { type ActiveFilterChip } from "@/components/admin/FilterViewTools";
import type { PinnedFilter } from "@/components/admin/PinnedFilters";
import AdminLiveFilters from "@/components/admin/AdminLiveFilters";
import {
  AdminFilterBar,
  AdminPageHeader,
  AdminResultsCount
} from "@/components/admin/AdminPageChrome";

export const dynamic = "force-dynamic";
export const metadata = { title: "مشتریان | پنل مدیریت نان تارت" };

const PAGE_SIZE = 15;

const filterLabels: Record<string, string> = {
  vip: "مشتریان ویژه",
  blocked: "مسدودشده‌ها"
};

export default async function AdminCustomersPage({
  searchParams
}: {
  searchParams: { q?: string; filter?: string; day?: string; page?: string };
}) {
  const admin = await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const q = (searchParams.q ?? "").trim();
  const filter = searchParams.filter ?? "";
  const day = searchParams.day === "today" ? "today" : "";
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
    if (day === "today") {
      const today = tehranToday();
      query = query.gte("registered_at", dayStartISO(today)).lte("registered_at", dayEndISO(today));
    }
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
  /* میان‌برهای دید: فیلترهای فعلی حفظ و صفحه به ۱ برمی‌گردد */
  const viewUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({ q, filter, day, page: "1", ...over });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    return `/admin/customers?${params.toString()}`;
  };
  /* میان‌برهای دیدِ آماده زیر فیلترها: همان فیلترهای پرکاربرد با یک لمس، همه در نشانی صفحه */
  const shortcuts = [
    { label: "امروز", href: viewUrl({ day: "today" }), active: day === "today" },
    { label: "مشتریان ویژه", href: viewUrl({ filter: "vip" }), active: filter === "vip" },
    { label: "مسدودشده‌ها", href: viewUrl({ filter: "blocked" }), active: filter === "blocked" }
  ];
  /* چیپ فیلترهای فعال بالای جدول */
  const activeFilters: ActiveFilterChip[] = [
    ...(q ? [{ key: "q", label: "جست‌وجو", value: q, removeHref: viewUrl({ q: "" }) }] : []),
    ...(filter ? [{ key: "filter", label: "فیلتر", value: filterLabels[filter] ?? filter, removeHref: viewUrl({ filter: "" }) }] : []),
    ...(day ? [{ key: "day", label: "ثبت‌نام", value: "امروز", removeHref: viewUrl({ day: "" }) }] : [])
  ];
  const hasActiveFilters = Boolean(q || filter || day);

  /* پیش‌فرض‌های سودمند پین فیلترها؛ نخستین بازدید بذر می‌شوند و بعد از آن همان localStorage کاربر حرف آخر را می‌زند */
  const pinnedDefaults: PinnedFilter[] = [
    { id: "customers-today", name: "مشتریان امروز", href: "/admin/customers?day=today" },
    { id: "customers-vip", name: "مشتریان ویژه", href: "/admin/customers?filter=vip" }
  ];

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="مشتری‌ها"
        description={`${faNumber(count)} مشتری · صفحهٔ ${faNumber(page)} از ${faNumber(pages)}`}
      />

      <AdminFilterBar
        label="فیلتر مشتریان"
        clear={
          hasActiveFilters ? (
            <Link
              href="/admin/customers"
              className="inline-flex min-h-10 items-center rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
            >
              پاک‌کردن فیلترها
            </Link>
          ) : null
        }
      >
        <AdminLiveFilters className="flex flex-wrap items-center gap-2">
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
        </AdminLiveFilters>
      </AdminFilterBar>

      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}

      <FilterViewTools
        shortcuts={shortcuts}
        activeFilters={activeFilters}
        pins={{ list: "customers", userKey: admin.id, currentHref: viewUrl({}), defaults: pinnedDefaults }}
      />

      <AdminResponsiveTable
        anchorId="customers-list-top"
        wrapperClassName="overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        tableClassName="w-full min-w-[720px] text-sm"
      >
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
              <td data-label="مشتری" data-card="primary" className="p-3">
                <Link href={`/admin/customers/${customer.id}`} className="font-bold hover:text-tart-red">{customer.full_name}</Link>
                <span className="mt-1 block">
                  <PhoneActions phone={customer.phone} name={customer.full_name} compact />
                </span>
              </td>
              <td data-label="سفارش‌ها" className="p-3 font-nums text-xs">{faNumber(customer.total_orders ?? 0)}</td>
              <td data-label="مجموع خرید" data-card="amount" className="p-3 font-nums text-xs">{formatToman(customer.total_spent ?? 0, false)}</td>
              <td data-label="آخرین سفارش" className="p-3 font-nums text-[11px] text-tart-muted">
                {customer.last_order_at ? formatJalali(customer.last_order_at) : "—"}
              </td>
              <td data-label="وضعیت" data-card="status" className="p-3">
                <div className="flex flex-wrap gap-1">
                  {customer.is_vip && <span className="rounded-full bg-tart-gold/15 px-2 py-0.5 text-[10px] font-bold text-tart-brown">ویژه</span>}
                  {customer.is_blocked && <span className="rounded-full bg-tart-red/10 px-2 py-0.5 text-[10px] font-bold text-tart-red-dark">مسدود</span>}
                  {!customer.is_vip && !customer.is_blocked && <span className="rounded-full bg-tart-green/10 px-2 py-0.5 text-[10px] font-bold text-tart-green">فعال</span>}
                </div>
              </td>
            </tr>
          ))}
          {customers.length === 0 && (
            <tr>
              <td colSpan={5} className="p-4">
                <AdminEmptyState
                  filtered={hasActiveFilters}
                  clearHref="/admin/customers"
                  title="هنوز مشتری‌ای ثبت‌نام نکرده است."
                  description="با ثبت اولین سفارش (تلفنی یا فروشگاه) مشتری این‌جا ساخته می‌شود."
                  action={{ label: "ثبت سفارش تلفنی", href: "/admin/orders/phone" }}
                />
              </td>
            </tr>
          )}
        </tbody>
      </AdminResponsiveTable>

      {pages > 1 ? (
        <AdminPagination page={page} pages={pages} total={count} unit="مشتری" anchorId="customers-list-top" label="صفحه" />
      ) : (
        <AdminResultsCount>
          {faNumber(count)} مشتری · صفحهٔ {faNumber(page)} از {faNumber(pages)}
        </AdminResultsCount>
      )}
    </div>
  );
}
