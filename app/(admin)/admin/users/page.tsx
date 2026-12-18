import TeamAccessManager, { type TeamMember } from "@/components/admin/TeamAccessManager";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "دسترسی تیم | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default async function AdminUsersPage() {
  const admin = await requireAdmin("super_admin");
  const supabase = getSupabaseAdmin();
  let users: TeamMember[] = [];
  let loadError: string | null = null;

  if (!supabase) {
    loadError = "پایگاه‌داده متصل نیست؛ تنظیمات سرور را بررسی کنید.";
  } else {
    const { data, error } = await supabase
      .from("admin_users")
      .select("id, email, full_name, role, is_active, must_change_password, permissions, created_at, last_login_at")
      .order("created_at", { ascending: true });
    if (error) loadError = "فهرست حساب‌های تیم بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.";
    else users = (data ?? []) as TeamMember[];
  }

  return <TeamAccessManager initialUsers={users} currentAdminId={admin.id} loadError={loadError} />;
}
