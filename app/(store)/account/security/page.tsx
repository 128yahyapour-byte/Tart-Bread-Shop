import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { sessionDeviceLabel } from "@/lib/session-device";
import SecuritySessions from "@/components/account/SecuritySessions";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "امنیت حساب",
  robots: { index: false, follow: false }
};

type SessionRow = {
  id: string;
  user_agent: string | null;
  created_at: string;
  last_used_at?: string | null;
  expires_at: string;
};

export default async function AccountSecurityPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/security");

  const supabase = getSupabaseAdmin();
  let loadError = "";
  let rows: SessionRow[] = [];

  if (!supabase) {
    loadError = "پایگاه‌داده متصل نیست؛ فهرست نشست‌ها بارگذاری نشد.";
  } else {
    const nowIso = new Date().toISOString();
    const result = await supabase
      .from("sessions")
      .select("id, user_agent, created_at, last_used_at, expires_at")
      .eq("user_type", "customer")
      .eq("user_id", session.customer.id)
      .is("revoked_at", null)
      .gt("expires_at", nowIso)
      .order("last_used_at", { ascending: false })
      .limit(20);
    if (result.error && String(result.error.message ?? "").includes("last_used_at")) {
      /* تا migration ستون آخرین استفاده اعمال نشود، با زمان ساخت ادامه بده */
      const fallback = await supabase
        .from("sessions")
        .select("id, user_agent, created_at, expires_at")
        .eq("user_type", "customer")
        .eq("user_id", session.customer.id)
        .is("revoked_at", null)
        .gt("expires_at", nowIso)
        .order("created_at", { ascending: false })
        .limit(20);
      if (fallback.error) {
        loadError = "خواندن نشست‌های فعال انجام نشد؛ دوباره تلاش کنید.";
      } else {
        rows = ((fallback.data ?? []) as Omit<SessionRow, "last_used_at">[]).map((row) => ({
          ...row,
          last_used_at: row.created_at
        }));
      }
    } else if (result.error) {
      loadError = "خواندن نشست‌های فعال انجام نشد؛ دوباره تلاش کنید.";
    } else {
      rows = (result.data ?? []) as SessionRow[];
    }
  }

  const items = rows
    .map((row) => ({
      id: row.id,
      device: sessionDeviceLabel(row.user_agent),
      lastUsedAt: row.last_used_at ?? row.created_at,
      current: row.id === session.session.id
    }))
    .sort((a, b) => {
      if (a.current !== b.current) return a.current ? -1 : 1;
      return new Date(b.lastUsedAt).getTime() - new Date(a.lastUsedAt).getTime();
    })
    .map((item) => ({
      id: item.id,
      device: item.device,
      lastUsedLabel: formatJalali(item.lastUsedAt, true),
      current: item.current
    }));

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-bold text-tart-red-dark">امنیت حساب</p>
        <h2 className="mt-1 text-2xl font-extrabold">نشست‌ها و رمز عبور</h2>
        <p className="mt-2 max-w-3xl text-sm leading-7 text-tart-muted">
          دستگاه‌هایی که با حساب شما وارد شده‌اند را ببینید و هر کدام را جدا خارج کنید؛ با تغییر یا ساخت رمز عبور هم نشست‌های دستگاه‌های دیگر بسته می‌شوند.
        </p>
      </header>

      {loadError && (
        <p role="alert" className="rounded-2xl bg-tart-red/8 p-4 text-sm leading-7 text-tart-red-dark">
          {loadError}
        </p>
      )}

      <SecuritySessions sessions={items} hasPassword={session.customer.has_password} />
    </div>
  );
}
