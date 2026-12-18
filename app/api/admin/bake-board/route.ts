import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getBakeBoardData } from "@/lib/bake-board";

export const dynamic = "force-dynamic";

/** دادهٔ تختهٔ پخت امروز برای تازه‌سازی خودکار صفحه؛ فقط خواندن، برای staff و بالاتر. */
export async function GET() {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;

  const { data, error } = await getBakeBoardData();
  if (error || !data) {
    return NextResponse.json({ ok: false, message: error ?? "خواندن تختهٔ پخت انجام نشد." }, { status: 503 });
  }
  return NextResponse.json({ ok: true, board: data }, { headers: { "Cache-Control": "private, no-store" } });
}
