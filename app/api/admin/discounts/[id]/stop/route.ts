import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** توقف یک کد تخفیف همراه با ثبت در audit log */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ کد تخفیف معتبر نیست." }, { status: 400 });
  }

  const { data: before, error: readError } = await supabase
    .from("discount_codes")
    .select("id, code, is_active")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!before) {
    return NextResponse.json({ ok: false, message: "کد تخفیف پیدا نشد." }, { status: 404 });
  }
  if (!before.is_active) {
    return NextResponse.json(
      { ok: true, message: "این کد تخفیف از قبل متوقف شده است." },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const { error } = await supabase.from("discount_codes").update({ is_active: false }).eq("id", before.id);
  if (error) {
    return NextResponse.json({ ok: false, message: "توقف کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "stop_discount_code",
    "discount_code",
    before.id,
    { code: before.code, is_active: true },
    { code: before.code, is_active: false },
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: "کد تخفیف متوقف شد و دیگر در تسویه پذیرفته نمی‌شود." },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
