import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  isActive: z.boolean({ required_error: "وضعیت فعال‌بودن کد را انتخاب کنید.", invalid_type_error: "وضعیت فعال‌بودن کد را انتخاب کنید." })
});

/** فعال یا غیرفعال‌کردن سریع کد تخفیف همراه با ثبت در audit log */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ کد تخفیف معتبر نیست." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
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
    return NextResponse.json({ ok: false, message: "این کد تخفیف پیدا نشد یا قبلاً حذف شده است." }, { status: 404 });
  }

  const { data: updated, error } = await supabase
    .from("discount_codes")
    .update({ is_active: parsed.data.isActive })
    .eq("id", before.id)
    .select("id, code, is_active")
    .single();
  if (error || !updated) {
    return NextResponse.json({ ok: false, message: "تغییر وضعیت کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "toggle_discount_code",
    "discount_code",
    before.id,
    { code: before.code, is_active: Boolean(before.is_active) },
    { code: before.code, is_active: parsed.data.isActive },
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: parsed.data.isActive ? "کد تخفیف فعال شد." : "کد تخفیف غیرفعال شد.", code: updated },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
