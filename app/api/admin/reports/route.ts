import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { buildOrderReport } from "@/lib/reports";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireApiAdmin("accountant");
  if (isGuardError(guard)) return guard;

  const limit = checkRateLimit(request, "admin-reports", 30, 60_000, guard.admin.id);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "درخواست گزارش بیش از حد تکرار شده؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const params = new URL(request.url).searchParams;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";

  try {
    const report = await buildOrderReport(supabase, from, to);
    return NextResponse.json({ ok: true, report }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "ساخت گزارش انجام نشد.";
    const status = message.includes("بارگذاری نشد") || message.includes("جزئیات اقلام") || message.includes("فهرست دسته‌بندی‌ها") ? 503 : 400;
    return NextResponse.json({ ok: false, message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
