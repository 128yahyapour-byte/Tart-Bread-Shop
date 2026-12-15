import { NextResponse } from "next/server";
import { CUSTOMER_COOKIE, ADMIN_COOKIE, revokeSession, clearSessionCookie } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** خروج: باطل‌کردن سشن و پاک‌کردن کوکی (مشتری یا مدیر) */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const type = body?.type === "admin" ? "admin" : "customer";
  const cookieName = type === "admin" ? ADMIN_COOKIE : CUSTOMER_COOKIE;
  const token = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${cookieName}=`))
    ?.split("=")[1];

  if (token) await revokeSession(type, decodeURIComponent(token));
  await clearSessionCookie(cookieName);
  return NextResponse.json({ ok: true });
}
