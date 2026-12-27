import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { loadPosState } from "@/lib/pos";

export const dynamic = "force-dynamic";

/** دادهٔ کامل صندوق فروش حضوری برای صفحه و تازه‌سازی پس از هر فروش */
export async function GET() {
  const guard = await requireApiAdmin("staff", "pos.sell");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const state = await loadPosState(supabase, guard.admin);
  return NextResponse.json({ ok: true, state }, { headers: { "Cache-Control": "private, no-store" } });
}
