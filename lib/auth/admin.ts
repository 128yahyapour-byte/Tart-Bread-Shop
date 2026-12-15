import { redirect } from "next/navigation";
import { getAdminSession, type AdminRecord } from "@/lib/auth/session";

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

/** گارد صفحه‌های پنل: بدون سشن → هدایت به ورود */
export async function requireAdmin(minimum: AdminRole = "accountant"): Promise<AdminRecord> {
  const session = await getAdminSession(false);
  if (!session) redirect("/admin/login");
  if (!roleCan(session.admin.role, minimum)) redirect("/admin?denied=1");
  return session.admin;
}
