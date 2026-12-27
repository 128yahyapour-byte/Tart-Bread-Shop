import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import { formatJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import AdminPagination from "@/components/admin/AdminPagination";
import AdminResponsiveTable from "@/components/admin/AdminResponsiveTable";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import AdminLiveFilters from "@/components/admin/AdminLiveFilters";
import {
  AdminFilterBar,
  AdminPageHeader,
  AdminResultsCount
} from "@/components/admin/AdminPageChrome";

export const dynamic = "force-dynamic";
export const metadata = { title: "تاریخچهٔ اقدامات | پنل مدیریت نان تارت" };

const PAGE_SIZE = 25;

const actionLabels: Record<string, string> = {
  admin_login: "ورود مدیر",
  admin_login_failed: "ورود ناموفق",
  admin_password_change: "تغییر رمز مدیر",
  create_product: "ایجاد محصول",
  update_product: "ویرایش محصول",
  deactivate_product: "غیرفعال‌سازی محصول",
  upload_image: "بارگذاری تصویر",
  add_product_image: "افزودن تصویر",
  set_cover_image: "تصویر جلد",
  delete_product_image: "حذف تصویر",
  add_product_variant: "افزودن واریانت",
  update_product_variant: "ویرایش واریانت",
  delete_product_variant: "حذف واریانت",
  create_category: "ایجاد دسته",
  update_category: "ویرایش دسته",
  delete_category: "حذف دسته",
  reorder_categories: "ترتیب دسته‌ها",
  update_order_status: "تغییر وضعیت سفارش",
  update_order_notes: "یادداشت سفارش",
  mark_order_paid: "تأیید پرداخت",
  send_order_sms: "ارسال پیامک",
  update_customer: "ویرایش مشتری",
  customer_wallet_charge: "شارژ دستی کیف پول",
  customer_wallet_refund: "ثبت بازگشت وجه کیف پول",
  wallet_topup: "شارژ آنلاین کیف پول",
  subscription_basket_update: "ویرایش سبد اشتراک",
  update_setting: "تغییر تنظیمات",
  update_announcement: "ویرایش اطلاعیهٔ فروشگاه"
};

export default async function AuditLogPage({
  searchParams
}: {
  searchParams: { q?: string; page?: string };
}) {
  await requireAdmin("admin");
  const supabase = getSupabaseAdmin();
  const q = (searchParams.q ?? "").trim();
  const page = Math.max(1, Number(searchParams.page) || 1);

  let count = 0;
  let entries: any[] = [];
  if (supabase) {
    let query = supabase
      .from("audit_log")
      .select("id, action, entity_type, entity_id, created_at, admin_users(full_name, phone), ip_address", { count: "exact" });
    if (q) query = query.or(`action.ilike.%${q}%,entity_type.ilike.%${q}%`);
    const from = (page - 1) * PAGE_SIZE;
    const { data, error, count: exact } = await query
      .order("created_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (!error) {
      entries = data ?? [];
      count = exact ?? 0;
    }
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="تاریخچهٔ اقدامات"
        description={`${faNumber(count)} رکورد · همهٔ اقدامات مدیران با جزئیات قبل/بعد`}
      />

      <AdminFilterBar
        label="جست‌وجوی تاریخچهٔ اقدامات"
        clear={
          q ? (
            <Link
              href="/admin/audit"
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
            placeholder="جست‌وجوی اقدام یا موجودیت…"
            className="min-w-56 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
          />
          <button type="submit" className="rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white">اعمال</button>
        </AdminLiveFilters>
      </AdminFilterBar>

      <AdminResponsiveTable
        anchorId="audit-list-top"
        wrapperClassName="overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        tableClassName="w-full min-w-[720px] text-sm"
      >
        <thead>
          <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
            <th className="p-3 text-right font-bold">اقدام</th>
            <th className="p-3 text-right font-bold">مدیر</th>
            <th className="p-3 text-right font-bold">موجودیت</th>
            <th className="p-3 text-right font-bold">IP</th>
            <th className="p-3 text-right font-bold">زمان</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-b border-tart-charcoal/4 hover:bg-tart-cream/60">
              <td data-label="اقدام" data-card="primary" className="p-3 text-xs font-bold">{actionLabels[entry.action] ?? entry.action}</td>
              <td data-label="مدیر" className="p-3 text-xs">
                {entry.admin_users?.full_name ?? "—"}
                <span dir="ltr" className="block text-[10px] text-tart-muted">{entry.admin_users?.phone ?? ""}</span>
              </td>
              <td data-label="موجودیت" className="p-3 text-xs">
                <span dir="ltr" className="font-latin">{entry.entity_type ?? "—"}</span>
                {entry.entity_id && <span dir="ltr" className="block font-latin text-[9px] text-tart-muted">{entry.entity_id.slice(0, 8)}…</span>}
              </td>
              <td data-label="IP" dir="ltr" className="p-3 font-nums text-[10px] text-tart-muted">{entry.ip_address ?? "—"}</td>
              <td data-label="زمان" className="p-3 font-nums text-[11px] text-tart-muted">{formatJalali(entry.created_at, true)}</td>
            </tr>
          ))}
          {entries.length === 0 && (
            <tr>
              <td colSpan={5} className="p-4">
                <AdminEmptyState
                  filtered={Boolean(q)}
                  clearHref="/admin/audit"
                  title="هنوز رویدادی در دفتر حسابرسی ثبت نشده است."
                  description="هر اقدام مدیران پنل از این پس همین‌جا ثبت می‌شود."
                  action={{ label: "بازگشت به داشبورد", href: "/admin" }}
                />
              </td>
            </tr>
          )}
        </tbody>
      </AdminResponsiveTable>

      {pages > 1 ? (
        <AdminPagination page={page} pages={pages} total={count} unit="رکورد" anchorId="audit-list-top" label="صفحه" />
      ) : (
        <AdminResultsCount>
          {faNumber(count)} رکورد · صفحهٔ {faNumber(page)} از {faNumber(pages)}
        </AdminResultsCount>
      )}
    </div>
  );
}
