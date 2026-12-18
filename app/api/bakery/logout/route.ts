import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { BAKERY_COOKIE, clearBakeryCookie, revokeBakerySession } from "@/lib/bakery-panel";

export const dynamic = "force-dynamic";

/** خروج صاحب نانوایی از پنل */
export async function POST() {
  const token = cookies().get(BAKERY_COOKIE)?.value;
  await revokeBakerySession(token ?? "");
  await clearBakeryCookie();
  return NextResponse.json({ ok: true, message: "از پنل خارج شدید." });
}
