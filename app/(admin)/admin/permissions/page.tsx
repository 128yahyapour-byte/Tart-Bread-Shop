import PermissionsManager, { type PermissionUser } from "@/components/admin/PermissionsManager";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { normalizeStoredPermissions } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";
export const metadata = { title: "مجوزهای دسترسی | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default async function AdminPermissionsPage() {
  const admin = await requireAdmin("super_admin", "permissions.manage");
  const supabase = getSupabaseAdmin();
  let users: PermissionUser[] = [];
  let loadError: string | null = null;

  if (!supabase) {
    loadError = "پایگاه‌داده متصل نیست؛ تنظیمات سرور را بررسی کنید.";
  } else {
    const { data, error } = await supabase
      .from("admin_users")
      .select("id, phone, full_name, role, is_active, permissions, last_login_at")
      .order("created_at", { ascending: true });
    if (error) {
      loadError = "فهرست اعضای تیم بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.";
    } else {
      users = (data ?? []).map((user: any) => ({
        id: user.id,
        phone: user.phone,
        full_name: user.full_name,
        role: user.role,
        is_active: Boolean(user.is_active),
        permissions: normalizeStoredPermissions(user.permissions),
        last_login_at: user.last_login_at ?? null
      }));
    }
  }

  return <PermissionsManager initialUsers={users} currentAdminId={admin.id} loadError={loadError} />;
}
