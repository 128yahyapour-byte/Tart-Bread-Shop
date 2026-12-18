import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isCashDrawerDate, loadCashDrawerData } from "@/lib/cash-drawer";

export const dynamic = "force-dynamic";

/** دادهٔ صندوق روز: جمع‌ها، سفارش‌های روز تهران و وضعیت بسته‌شدن */
export async function GET(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  }

  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!isCashDrawerDate(date)) {
    return NextResponse.json(
      { ok: false, message: "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید." },
      { status: 400 }
    );
  }

  try {
    const data = await loadCashDrawerData(supabase, date);
    return NextResponse.json(
      { ok: true, ...data },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "خواندن صندوق روز انجام نشد." },
      { status: 503 }
    );
  }
}
