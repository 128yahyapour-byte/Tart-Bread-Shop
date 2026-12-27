import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import { hasAdminPermission } from "@/lib/auth/permissions";
import { isSmsReady } from "@/lib/auth/sms";
import AdminPagination from "@/components/admin/AdminPagination";
import { formatJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import SmsRowActions from "@/components/admin/SmsRowActions";
import SmsConnectionCard from "@/components/admin/SmsConnectionCard";
import SmsFailedResendButton from "@/components/admin/SmsFailedResendButton";
import AdminLiveFilters from "@/components/admin/AdminLiveFilters";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import {
  AdminFilterBar,
  AdminPageHeader,
  AdminResultsCount
} from "@/components/admin/AdminPageChrome";

export const dynamic = "force-dynamic";
export const metadata = { title: "پیامک‌های ارسالی | پنل مدیریت نان تارت" };

const statusLabels: Record<string, { label: string; className: string }> = {
  sent: { label: "ارسال‌شده", className: "bg-tart-green/10 text-tart-green" },
  failed: { label: "ناموفق", className: "bg-tart-red/8 text-tart-red-dark" },
  skipped: { label: "بدون پیکربندی", className: "bg-tart-charcoal/6 text-tart-muted" },
  rejected: { label: "ردشده", className: "bg-tart-red/8 text-tart-red-dark" }
};

const deliveryLabels: Record<string, string> = {
  phone: "رسیده به گوشی",
  operator: "رسیده به مخابرات",
  provider: "رسیده به سرویس‌دهنده",
  failed: "ناموفق در تحویل",
  pending: "در انتظار تحویل",
  unknown: "وضعیت نامشخص"
};

const templateLabels: Record<string, string> = {
  otp: "کد ورود",
  order_status: "وضعیت سفارش",
  manual: "دستی",
  subscription: "اشتراک نان",
  waitlist: "خبرم کن",
  review_reminder: "یادآوری نظر",
  wholesale_reminder: "یادآوری عمده",
  b2b_weekly: "عمدهٔ هفتگی"
};

const TEMPLATE_KEYS = ["otp", "order_status", "manual", "subscription", "waitlist", "review_reminder", "wholesale_reminder", "b2b_weekly"];
const STATUS_KEYS = ["sent", "failed", "skipped", "rejected"];

export default async function AdminSmsPage({
  searchParams
}: {
  searchParams?: { q?: string; template?: string; status?: string; page?: string };
}) {
  const admin = await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const configured = await isSmsReady();
  const canManageKeys = admin.role === "super_admin" || admin.role === "admin";
  const q = (searchParams?.q ?? "").trim();
  const template = searchParams?.template ?? "";
  const status = searchParams?.status ?? "";
  const page = Math.max(1, Number(searchParams?.page) || 1);
  const PAGE_SIZE = 20;

  let rows: any[] = [];
  let count = 0;
  let loadError: string | null = null;
  if (supabase) {
    let query = supabase
      .from("sms_log")
      .select("id, phone, message, template, status, provider, provider_ref, delivery_status, delivery_code, delivery_checked_at, sent_at", { count: "exact" })
      .order("sent_at", { ascending: false });
    if (q) query = query.or(`phone.ilike.%${q}%,message.ilike.%${q}%`);
    if (template && TEMPLATE_KEYS.includes(template)) query = query.eq("template", template);
    if (status && STATUS_KEYS.includes(status)) query = query.eq("status", status);
    const from = (page - 1) * PAGE_SIZE;
    const { data, error, count: exact } = await query.range(from, from + PAGE_SIZE - 1);
    if (error) loadError = "خواندن پیامک‌ها انجام نشد؛ کمی بعد دوباره تلاش کنید.";
    rows = data ?? [];
    count = exact ?? 0;
  } else {
    loadError = "پایگاه‌داده متصل نیست.";
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const canManage = hasAdminPermission(admin, "orders.view");
  const hasActiveFilters = Boolean(q || template || status);

  /* تعداد پیامک‌های ناموفق قابل ارسال دوباره (کد ورود متن پوشیده دارد و دوباره فرستاده نمی‌شود) */
  let failedCount = 0;
  if (supabase && configured && canManage) {
    const { count: failedTotal } = await supabase
      .from("sms_log")
      .select("id", { count: "exact", head: true })
      .in("status", ["failed", "rejected"])
      .or("template.is.null,template.neq.otp");
    failedCount = failedTotal ?? 0;
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="پیامک‌های ارسالی"
        description={
          <>
            همهٔ تلاش‌های ارسال پیامک از طریق فراپیامک؛ وضعیت رسیدن به گوشی هر پیامک را با «استعلام تحویل» بگیرید، هر ساعت خودکار هم بررسی می‌شود و پیامک‌های ناموفق را دوباره بفرستید.{" "}
            <Link href="/admin/sms/inbox" className="font-bold text-tart-red-dark underline decoration-tart-red/30 underline-offset-4">
              پیامک‌های دریافتی ←
            </Link>
          </>
        }
        actions={
          !configured ? (
            <span className="rounded-full bg-tart-gold/15 px-4 py-2 text-xs font-bold text-tart-brown">
              پیکربندی فراپیامک کامل نیست؛ ارسال و استعلام غیرفعال است.
            </span>
          ) : failedCount > 0 && canManage ? (
            <SmsFailedResendButton count={failedCount} />
          ) : undefined
        }
      />

      <AdminFilterBar
        label="فیلتر پیامک‌های ارسالی"
        clear={
          hasActiveFilters ? (
            <Link
              href="/admin/sms"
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
            placeholder="جست‌وجوی شمارهٔ کامل یا متن پیام…"
            className="min-w-44 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm"
          />
          <select name="template" defaultValue={template} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-xs font-bold">
            <option value="">همهٔ قالب‌ها</option>
            {TEMPLATE_KEYS.map((key) => (
              <option key={key} value={key}>{templateLabels[key] ?? key}</option>
            ))}
          </select>
          <select name="status" defaultValue={status} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-xs font-bold">
            <option value="">همهٔ وضعیت‌ها</option>
            {STATUS_KEYS.map((key) => (
              <option key={key} value={key}>{statusLabels[key]?.label ?? key}</option>
            ))}
          </select>
          <button type="submit" className="rounded-xl bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white">اعمال</button>
        </AdminLiveFilters>
      </AdminFilterBar>

      <SmsConnectionCard canManageKeys={canManageKeys} />

      {loadError && <p role="alert" className="rounded-2xl bg-tart-red/8 p-4 text-sm text-tart-red-dark">{loadError}</p>}

      {rows.length === 0 && !loadError ? (
        <AdminEmptyState
          filtered={hasActiveFilters}
          clearHref="/admin/sms"
          title="هنوز پیامکی ارسال نشده است."
          description="به‌محض نخستین ارسال (کد ورود، وضعیت سفارش یا پیام دستی) همین‌جا دیده می‌شود."
          action={{ label: "پیامک‌های دریافتی", href: "/admin/sms/inbox" }}
        />
      ) : (
        <div id="sms-list-top" className="scroll-mt-24 space-y-2">
          {(rows as any[]).map((row) => {
            const badge = statusLabels[row.status] ?? { label: row.status ?? "—", className: "bg-tart-charcoal/6 text-tart-muted" };
            const deliveryLabel = row.delivery_status ? (deliveryLabels[row.delivery_status] ?? row.delivery_status) : null;
            return (
              <article key={row.id} className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong dir="ltr" className="font-nums text-xs">{row.phone}</strong>
                      <span className="rounded-full bg-tart-cream px-2.5 py-0.5 text-[10px] font-bold text-tart-brown">
                        {templateLabels[row.template] ?? row.template ?? "—"}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.className}`}>{badge.label}</span>
                      {deliveryLabel && (
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${row.delivery_status === "phone" ? "bg-tart-green/10 text-tart-green" : row.delivery_status === "failed" ? "bg-tart-red/8 text-tart-red-dark" : "bg-tart-gold/15 text-tart-brown"}`}>
                          {deliveryLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-xs leading-6 text-tart-charcoal">{row.message}</p>
                    <p className="mt-1 text-[10px] text-tart-muted">
                      {formatJalali(row.sent_at, true)}
                      {row.provider && ` · ${row.provider}`}
                      {row.provider_ref && ` · رهگیری: ${row.provider_ref}`}
                    </p>
                  </div>
                  {canManage && (
                    <SmsRowActions
                      id={row.id}
                      status={row.status ?? ""}
                      hasProviderRef={Boolean(row.provider_ref)}
                      configured={configured}
                    />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {rows.length > 0 && !loadError ? (
        <AdminPagination page={page} pages={pages} total={count} unit="پیامک" anchorId="sms-list-top" label="صفحه" />
      ) : (
        <AdminResultsCount>{faNumber(count)} پیامک</AdminResultsCount>
      )}
    </div>
  );
}
