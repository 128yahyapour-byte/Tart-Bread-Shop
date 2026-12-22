import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/auth/admin";
import { formatJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import SmsInboxSync from "@/components/admin/SmsInboxSync";
import { AdminPageHeader, AdminResultsCount } from "@/components/admin/AdminPageChrome";
import AdminPagination from "@/components/admin/AdminPagination";

export const dynamic = "force-dynamic";
export const metadata = { title: "پیامک‌های دریافتی | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

const PAGE_SIZE = 20;

const actionLabels: Record<string, { label: string; className: string }> = {
  optout: { label: "انصراف از پیامک", className: "bg-tart-red/8 text-tart-red-dark" },
  optin: { label: "فعال‌سازی مجدد", className: "bg-tart-green/10 text-tart-green" }
};

function maskPhone(phone: string): string {
  const digits = String(phone ?? "").trim();
  if (digits.length < 8) return "••••";
  return `${digits.slice(0, 4)}•••••${digits.slice(-3)}`;
}

export default async function AdminSmsInboxPage({
  searchParams
}: {
  searchParams?: { page?: string };
}) {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const page = Math.max(1, Number(searchParams?.page) || 1);

  let rows: any[] = [];
  let count = 0;
  let loadError: string | null = null;
  if (supabase) {
    const from = (page - 1) * PAGE_SIZE;
    const result = await supabase
      .from("sms_inbox")
      .select("id, sender_phone, body, action, received_at", { count: "exact" })
      .order("received_at", { ascending: false })
      .range(from, from + PAGE_SIZE - 1);
    if (result.error) loadError = "خواندن پیامک‌های دریافتی انجام نشد؛ کمی بعد دوباره تلاش کنید.";
    rows = result.data ?? [];
    count = result.count ?? 0;
  } else {
    loadError = "پایگاه‌داده متصل نیست.";
  }

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const buildUrl = (over: Record<string, string>) => {
    const params = new URLSearchParams({ page: String(page), ...over });
    for (const [key, value] of [...params.entries()]) if (!value) params.delete(key);
    return `/admin/sms/inbox?${params.toString()}`;
  };

  const optOutCount = rows.filter((row) => row.action === "optout").length;
  const optInCount = rows.filter((row) => row.action === "optin").length;

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="پیامک‌های دریافتی"
        description="پیام‌هایی که مشتریان به خط فرستنده فراپیامک می‌فرستند. شماره‌ای که «۱۱» یا «لغو11» بفرستد از دریافت پیامک انصراف می‌دهد و با «۱۲» دوباره فعال می‌شود."
        actions={
          <>
            <Link href="/admin/sms" className="inline-flex min-h-10 items-center rounded-xl border border-tart-charcoal/12 bg-white px-4 py-2.5 text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark">
              پیامک‌های ارسالی ←
            </Link>
            <SmsInboxSync />
          </>
        }
      />

      <div className="flex flex-wrap gap-3 text-xs">
        <span className="rounded-2xl border border-tart-charcoal/6 bg-white px-4 py-3 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          پیام‌های ذخیره‌شده: <strong className="font-nums">{faNumber(count)}</strong>
        </span>
        <span className="rounded-2xl border border-tart-charcoal/6 bg-white px-4 py-3 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          انصراف‌ها: <strong className="font-nums text-tart-red-dark">{faNumber(optOutCount)}</strong>
        </span>
        <span className="rounded-2xl border border-tart-charcoal/6 bg-white px-4 py-3 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          فعال‌سازی‌های مجدد: <strong className="font-nums text-tart-green">{faNumber(optInCount)}</strong>
        </span>
      </div>

      {loadError && <p role="alert" className="rounded-2xl bg-tart-red/8 p-4 text-sm text-tart-red-dark">{loadError}</p>}

      {rows.length === 0 && !loadError ? (
        <p className="rounded-2xl border border-dashed border-tart-charcoal/15 p-8 text-center text-sm leading-7 text-tart-muted">
          هنوز پیام دریافتی ذخیره نشده است. با دکمهٔ «همگام‌سازی پیام‌های تازه» صندوق فراپیامک خوانده می‌شود؛ خودکار هم هر ۱۰ دقیقه همگام می‌شود.
        </p>
      ) : (
        <div id="sms-inbox-list-top" className="scroll-mt-24 space-y-2">
          {rows.map((row) => {
            const badge = actionLabels[row.action];
            return (
              <article key={row.id} className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong dir="ltr" className="font-nums text-xs">{maskPhone(row.sender_phone)}</strong>
                      {badge && (
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.className}`}>{badge.label}</span>
                      )}
                    </div>
                    <p dir="ltr" className="mt-1.5 text-xs leading-6 text-tart-charcoal">{row.body || "—"}</p>
                    <p className="mt-1 text-[10px] text-tart-muted">{formatJalali(row.received_at, true)}</p>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {rows.length > 0 && !loadError && (
        <AdminPagination page={page} pages={pages} total={count} unit="پیام دریافتی" anchorId="sms-inbox-list-top" buildUrl={buildUrl} label="صفحه" />
      )}
      <AdminResultsCount>{faNumber(rows.length)} پیام دریافتی</AdminResultsCount>
      <p className="text-[10px] leading-6 text-tart-muted">
        انصراف‌ها و فعال‌سازی‌های مجدد در audit log ثبت می‌شوند و شماره‌های انصرافی تا ارسال «۱۲» هیچ پیامکی دریافت نمی‌کنند.
      </p>
    </div>
  );
}
