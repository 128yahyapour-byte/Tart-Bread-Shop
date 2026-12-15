import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { roleCan, type AdminRole } from "@/lib/auth/admin";
import type { AdminRecord } from "@/lib/auth/session";

export interface ApiGuard {
  admin: AdminRecord;
}

/** گارد API پنل: سشن معتبر + سلسله‌مراتب نقش؛ در غیر این‌صورت پاسخ خطای فارسی */
export async function requireApiAdmin(minimum: AdminRole): Promise<ApiGuard | NextResponse> {
  const session = await getAdminSession(true);
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد پنل شوید." }, { status: 401 });
  }
  if (!roleCan(session.admin.role, minimum)) {
    return NextResponse.json({ ok: false, message: "برای این اقدام دسترسی ندارید." }, { status: 403 });
  }
  return { admin: session.admin };
}

export function isGuardError(value: unknown): value is NextResponse {
  return value instanceof NextResponse;
}
