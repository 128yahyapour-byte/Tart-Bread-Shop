import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { isQualityDate, loadQualityData, qualityCheckAverage } from "@/lib/quality";

export const dynamic = "force-dynamic";

const scoreField = (label: string) =>
  z
    .coerce
    .number({ invalid_type_error: `امتیاز «${label}» را انتخاب کنید.` })
    .int(`امتیاز «${label}» باید عدد صحیح باشد.`)
    .min(1, `امتیاز «${label}» باید بین ۱ تا ۵ باشد.`)
    .max(5, `امتیاز «${label}» باید بین ۱ تا ۵ باشد.`);

const bodySchema = z.object({
  date: z.string().refine(isQualityDate, "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید."),
  productId: z.string().uuid("محصول را انتخاب کنید."),
  bake_score: scoreField("پخت و رنگ"),
  salt_score: scoreField("نمک"),
  texture_score: scoreField("بافت"),
  weight_score: scoreField("وزن"),
  note: z.string().trim().max(500, "یادداشت طولانی است؛ حداکثر ۵۰۰ نویسه.").optional().or(z.literal(""))
});

/** کنترل‌های کیفیت یک روز تهران */
export async function GET(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const date = new URL(request.url).searchParams.get("date") ?? "";
  if (!isQualityDate(date)) {
    return NextResponse.json(
      { ok: false, message: "تاریخ تهران معتبر نیست؛ تاریخ را دوباره انتخاب کنید." },
      { status: 400 }
    );
  }

  try {
    const data = await loadQualityData(supabase, date);
    return NextResponse.json({ ok: true, ...data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "خواندن کنترل‌های کیفیت این روز انجام نشد." },
      { status: 503 }
    );
  }
}

/** ثبت یک کنترل کیفیت تازه برای محصول فعال و روز تهران */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;

  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id, name, is_active")
    .eq("id", input.productId)
    .maybeSingle();
  if (productError) {
    return NextResponse.json({ ok: false, message: "خواندن محصول انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!product || !product.is_active) {
    return NextResponse.json({ ok: false, message: "محصول انتخاب‌شده فعال نیست یا پیدا نشد." }, { status: 404 });
  }

  const { data: existing, error: existingError } = await supabase
    .from("bread_quality_checks")
    .select("id")
    .eq("check_date", input.date)
    .eq("product_id", product.id)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json({ ok: false, message: "بررسی کنترل کیفیت این محصول انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (existing) {
    return NextResponse.json(
      { ok: false, message: "برای این محصول در این روز قبلاً کنترل کیفیت ثبت شده است؛ همان ردیف را ویرایش کنید." },
      { status: 409 }
    );
  }

  const scores = {
    bake_score: input.bake_score,
    salt_score: input.salt_score,
    texture_score: input.texture_score,
    weight_score: input.weight_score
  };
  const average = Math.round(qualityCheckAverage(scores) * 10) / 10;
  const { data: check, error } = await supabase
    .from("bread_quality_checks")
    .insert({
      check_date: input.date,
      product_id: product.id,
      ...scores,
      note: input.note ? input.note : null,
      recorded_by: guard.admin.id
    })
    .select("id, check_date, product_id, bake_score, salt_score, texture_score, weight_score, note, recorded_by, updated_by, created_at, updated_at")
    .single();
  if (error || !check) {
    if (error?.code === "23505") {
      return NextResponse.json(
        { ok: false, message: "برای این محصول در این روز قبلاً کنترل کیفیت ثبت شده است؛ همان ردیف را ویرایش کنید." },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: false, message: "ثبت کنترل کیفیت انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "record_quality_check",
    "bread_quality_check",
    check.id,
    null,
    {
      check_date: input.date,
      product_id: product.id,
      product_name: product.name,
      ...scores,
      average,
      note: input.note || null
    },
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      message: "کنترل کیفیت ثبت شد.",
      check: {
        ...check,
        product_name: product.name,
        bake_score: Number(check.bake_score) || 0,
        salt_score: Number(check.salt_score) || 0,
        texture_score: Number(check.texture_score) || 0,
        weight_score: Number(check.weight_score) || 0,
        average
      }
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
