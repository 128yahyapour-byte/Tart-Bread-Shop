import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { loadAdminAlerts } from "@/lib/admin-alerts";
import { tehranToday } from "@/lib/admin/tehran";

export const dynamic = "force-dynamic";

/** شمار هشدارهای باز امروز برای نشانگر زنگ سربرگ پنل (کارمند و بالاتر، همان محاسبهٔ مرکز هشدارها) */
export async function GET() {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, count: null, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  }

  try {
    const data = await loadAdminAlerts(supabase, tehranToday());
    const count = data.rows.reduce((sum, row) => sum + row.count, 0);
    return NextResponse.json({ ok: true, count }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ ok: false, count: null, message: "خواندن هشدارهای امروز انجام نشد." }, { status: 503 });
  }
}
