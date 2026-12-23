import TeamAccessManager, { type TeamMember, type PresetOption } from "@/components/admin/TeamAccessManager";
import PermissionsManager, { type PermissionUser } from "@/components/admin/PermissionsManager";
import PermissionPresetsManager, { type PresetRecord, type PresetMember } from "@/components/admin/PermissionPresetsManager";
import { requireAdmin } from "@/lib/auth/admin";
import { normalizeStoredPermissions } from "@/lib/auth/permissions";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { countPresetMembers, listAdminPermissionPresets } from "@/lib/admin-presets";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "حساب‌ها و دسترسی‌ها | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

const tabs: { key: string; label: string }[] = [
  { key: "access", label: "حساب‌های تیم" },
  { key: "access-precise", label: "دسترسی دقیق هر نفر" },
  { key: "presets", label: "پیش‌تنظیم‌های دسترسی" }
];

export default async function AdminUsersPage({
  searchParams
}: {
  searchParams?: { tab?: string };
}) {
  const admin = await requireAdmin("super_admin");
  const supabase = getSupabaseAdmin();
  const tab = tabs.some((item) => item.key === searchParams?.tab) ? (searchParams?.tab as string) : "access";
  let loadError: string | null = null;

  let users: TeamMember[] = [];
  let permissionUsers: PermissionUser[] = [];
  let presets: PresetRecord[] = [];

  if (!supabase) {
    loadError = "پایگاه‌داده متصل نیست؛ تنظیمات سرور را بررسی کنید.";
  } else {
    const [usersResult, presetsResult] = await Promise.all([
      supabase
        .from("admin_users")
        .select("id, phone, full_name, role, is_active, must_change_password, permissions, preset_id, created_at, last_login_at")
        .order("created_at", { ascending: true }),
      listAdminPermissionPresets(supabase)
    ]);
    if (usersResult.error) {
      loadError = "فهرست حساب‌های تیم بارگذاری نشد؛ اتصال پایگاه‌داده را بررسی کنید.";
    } else {
      users = (usersResult.data ?? []).map((user: Record<string, unknown>) => ({
        id: String(user.id),
        phone: (user.phone as string | null) ?? null,
        full_name: String(user.full_name ?? ""),
        role: user.role as TeamMember["role"],
        is_active: Boolean(user.is_active),
        must_change_password: Boolean(user.must_change_password),
        permissions: normalizeStoredPermissions(user.permissions),
        preset_id: (user.preset_id as string | null) ?? null,
        created_at: String(user.created_at ?? ""),
        last_login_at: (user.last_login_at as string | null) ?? null
      }));
      permissionUsers = users.map((user) => ({
        id: user.id,
        phone: user.phone,
        full_name: user.full_name,
        role: user.role,
        is_active: user.is_active,
        permissions: user.permissions ?? null,
        last_login_at: user.last_login_at
      }));
    }
    /* شمار اعضای هر پیش‌تنظیم برای فهرست کنارش */
    const memberCounts = await Promise.all(
      presetsResult.map((preset) => countPresetMembers(supabase, preset.id))
    );
    presets = presetsResult.map((preset, index) => ({
      id: preset.id,
      name: preset.name,
      description: preset.description,
      permissions: preset.permissions,
      members: memberCounts[index] ?? 0
    }));
  }

  const presetMembers: PresetMember[] = users.map((user) => ({
    id: user.id,
    full_name: user.full_name,
    role: user.role,
    preset_id: user.preset_id ?? null
  }));

  const presetOptions: PresetOption[] = presets.map((preset) => ({ id: preset.id, name: preset.name }));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">پنل مدیریت</p>
          <h1 className="mt-1 text-2xl font-extrabold">حساب‌ها و دسترسی‌ها</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-tart-muted">
            حساب‌های پنل تیم، مجوز دقیق هر نفر و پیش‌تنظیم‌های دسترسی نام‌دار (مثل «آشپزخانه» یا «رسید») را یک‌جا مدیریت کنید.
          </p>
        </div>
        <Link href="/admin/audit" className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark">
          دفتر حسابرسی ←
        </Link>
      </header>

      <nav aria-label="بخش‌های حساب‌ها و دسترسی‌ها" className="flex flex-wrap gap-1.5">
        {tabs.map((item) => (
          <Link
            key={item.key}
            href={`/admin/users?tab=${item.key}`}
            aria-current={tab === item.key ? "true" : undefined}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${tab === item.key ? "bg-tart-charcoal text-white" : "border border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red-dark"}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {loadError && <p role="alert" className="rounded-2xl bg-tart-red/8 p-4 text-sm text-tart-red-dark">{loadError}</p>}

      {!loadError && tab === "access" && (
        <TeamAccessManager initialUsers={users} currentAdminId={admin.id} presets={presetOptions} loadError={null} />
      )}

      {!loadError && tab === "access-precise" && (
        <PermissionsManager initialUsers={permissionUsers} currentAdminId={admin.id} loadError={null} />
      )}

      {!loadError && tab === "presets" && (
        <PermissionPresetsManager initialPresets={presets} members={presetMembers} currentAdminId={admin.id} />
      )}
    </div>
  );
}
