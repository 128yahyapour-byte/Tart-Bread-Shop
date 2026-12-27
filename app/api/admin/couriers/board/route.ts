import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadCourierBoardData } from "@/lib/courier-board";

export const dynamic = "force-dynamic";

/** دادهٔ میز فرمان زندهٔ پیک‌ها برای تازه‌سازی هر دقیقه */
export async function GET() {
  const guard = await requireApiAdmin("staff", "orders.view");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  try {
    const board = await loadCourierBoardData(supabase);
    return NextResponse.json({ ok: true, board }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "خواندن میز فرمان پیک‌ها انجام نشد." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
