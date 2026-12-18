import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { qualityCheckAverage } from "@/lib/quality";

export const dynamic = "force-dynamic";

const scoreField = (label: string) =>
  z
    .coerce
    .number({ invalid_type_error: `امتیاز «${label}» را انتخاب کنید.` })
    .int(`امتیاز «${label}» باید عدد صحیح باشد.`)
    .min(1, `امتیاز «${label}» باید بین ۱ تا ۵ باشد.`)
    .max(5, `امتیاز «${label}» باید بین ۱ تا ۵ باشد.`);

const bodySchema = z.object({
  bake_score: scoreField("پخت و رنگ"),
  salt_score: scoreField("نمک"),
  texture_score: scoreField("بافت"),
  weight_score: scoreField("وزن"),
  note: z.string().trim().max(500, "یادداشت طولانی است؛ حداکثر ۵۰۰ نویسه.").optional().or(z.literal(""))
});

/** ویرایش کنترل کیفیت همان روز برای همان محصول همراه با ثبت در audit log */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ کنترل کیفیت معتبر نیست." }, { status: 400 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;

  const { data: before, error: readError } = await supabase
    .from("bread_quality_checks")
    .select("id, check_date, product_id, bake_score, salt_score, texture_score, weight_score, note, recorded_by, updated_by, created_at, updated_at")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن کنترل کیفیت انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!before) {
    return NextResponse.json({ ok: false, message: "این کنترل کیفیت پیدا نشد." }, { status: 404 });
  }

  const oldScores = {
    bake_score: Number(before.bake_score) || 0,
    salt_score: Number(before.salt_score) || 0,
    texture_score: Number(before.texture_score) || 0,
    weight_score: Number(before.weight_score) || 0
  };
  const newScores = {
    bake_score: input.bake_score,
    salt_score: input.salt_score,
    texture_score: input.texture_score,
    weight_score: input.weight_score
  };
  const updatedAt = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from("bread_quality_checks")
    .update({
      ...newScores,
      note: input.note ? input.note : null,
      updated_by: guard.admin.id,
      updated_at: updatedAt
    })
    .eq("id", before.id)
    .select("id, check_date, product_id, bake_score, salt_score, texture_score, weight_score, note, recorded_by, updated_by, created_at, updated_at")
    .single();
  if (error || !updated) {
    return NextResponse.json({ ok: false, message: "ویرایش کنترل کیفیت انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  const { data: product } = await supabase
    .from("products")
    .select("id, name")
    .eq("id", before.product_id)
    .maybeSingle();
  const productName = product?.name ?? "محصول نامشخص";

  await logAdminAction(
    guard.admin.id,
    "update_quality_check",
    "bread_quality_check",
    before.id,
    {
      check_date: before.check_date,
      product_id: before.product_id,
      product_name: productName,
      ...oldScores,
      average: Math.round(qualityCheckAverage(oldScores) * 10) / 10,
      note: before.note ?? null
    },
    {
      check_date: before.check_date,
      product_id: before.product_id,
      product_name: productName,
      ...newScores,
      average: Math.round(qualityCheckAverage(newScores) * 10) / 10,
      note: input.note || null
    },
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      message: "کنترل کیفیت ویرایش شد.",
      check: {
        ...updated,
        product_name: productName,
        bake_score: newScores.bake_score,
        salt_score: newScores.salt_score,
        texture_score: newScores.texture_score,
        weight_score: newScores.weight_score,
        average: Math.round(qualityCheckAverage(newScores) * 10) / 10
      }
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
