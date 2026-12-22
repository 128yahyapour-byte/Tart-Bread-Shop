import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { roleCan, type AdminRole } from "@/lib/auth/admin";
import { hasAdminPermission, permissionForPath } from "@/lib/auth/permissions";
import type { AdminRecord } from "@/lib/auth/session";

export interface ApiGuard {
  admin: AdminRecord;
}

/**
 * گارد API پنل: سشن معتبر + سلسله‌مراتب نقش و مجوز دقیق مسیر؛ در غیر این‌صورت
 * پاسخ خطای فارسی. مسیر و متد درخواست را middleware در هدرهای داخلی می‌گذارد.
 */
export async function requireApiAdmin(minimum: AdminRole, permission?: string): Promise<ApiGuard | NextResponse> {
  const session = await getAdminSession(true);
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد پنل شوید." }, { status: 401 });
  }
  const admin = session.admin;
  const pathname = headers().get("x-tart-admin-path") ?? "";
  const method = headers().get("x-tart-admin-method") ?? "GET";
  const required = permission ?? (pathname ? permissionForPath(pathname, method) : null);

  if (required) {
    if (!hasAdminPermission(admin, required)) {
      return NextResponse.json({ ok: false, message: "برای این اقدام دسترسی ندارید." }, { status: 403 });
    }
  }

  /* حداقل نقش در همهٔ حالت‌ها چک می‌شود؛ مجوز سفارشی فقط جایگزین نقشهٔ مسیر است */
  if (!roleCan(admin.role, minimum)) {
    return NextResponse.json({ ok: false, message: "برای این اقدام دسترسی ندارید." }, { status: 403 });
  }
  return { admin };
}

export function isGuardError(value: unknown): value is NextResponse {
  return value instanceof NextResponse;
}
