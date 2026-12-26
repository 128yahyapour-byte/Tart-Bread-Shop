import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

/** وضعیت سبک نشست مشتری برای سربرگ: فقط «وارد شده یا نه» و نام نمایشی */
export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ ok: false }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  const name = String(session.customer.full_name ?? "").trim();
  return NextResponse.json(
    { ok: true, name: name && name !== "مشتری نان تارت" ? name : "" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
