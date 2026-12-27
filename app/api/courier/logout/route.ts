import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { COURIER_COOKIE, clearCourierCookie, revokeCourierSession } from "@/lib/courier-panel";

export const dynamic = "force-dynamic";

/** خروج پیک از پنل */
export async function POST() {
  const token = cookies().get(COURIER_COOKIE)?.value;
  await revokeCourierSession(token ?? "");
  await clearCourierCookie();
  return NextResponse.json({ ok: true, message: "از پنل پیک خارج شدید." });
}
