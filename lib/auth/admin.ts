import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminSession, type AdminRecord } from "@/lib/auth/session";
import { hasAdminPermission, permissionForPath } from "@/lib/auth/permissions";

export type AdminRole = AdminRecord["role"];

const roleRank: Record<AdminRole, number> = {
  accountant: 1,
  staff: 2,
  admin: 3,
  super_admin: 4
};

/** آیا نقش مجاز است؟ سلسله‌مراتب: super_admin > admin > staff > accountant */
export function roleCan(role: AdminRole, minimum: AdminRole): boolean {
  return roleRank[role] >= roleRank[minimum];
}

/**
 * گارد صفحه‌های پنل: بدون سشن → هدایت به ورود.
 * مجوز صفحه از مسیر درخواست (که middleware در هدر می‌گذارد) یا پارامتر permission
 * خوانده می‌شود؛ مجوزهای سفارشی عضو بر سلسله‌مراتب نقش اولویت دارند و مدیر ارشد
 * همیشه به همهٔ بخش‌ها دسترسی دارد.
 */
export async function requireAdmin(minimum: AdminRole = "accountant", permission?: string): Promise<AdminRecord> {
  const session = await getAdminSession(false);
  if (!session) redirect("/admin/login");
  const admin = session.admin;
  const pathname = headers().get("x-tart-admin-path") ?? "";
  const required = permission ?? (pathname ? permissionForPath(pathname, "GET") : null);

  if (required) {
    if (!hasAdminPermission(admin, required)) {
      if (pathname === "/admin" || pathname === "/admin/") redirect("/admin/no-access");
      redirect("/admin?denied=1");
    }
    if (Array.isArray(admin.permissions)) return admin;
  }

  if (!roleCan(admin.role, minimum)) redirect("/admin?denied=1");
  return admin;
}
