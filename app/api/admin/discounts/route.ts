import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { tehranToday } from "@/lib/admin/tehran";
import { loadDiscountData } from "@/lib/discount-codes";
import { discountColumns, discountInputSchema } from "@/lib/discount-input";

export const dynamic = "force-dynamic";

/** فهرست کدهای تخفیف، آمار خلاصه و محصولات/دسته‌های قابل انتخاب */
export async function GET() {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  try {
    const data = await loadDiscountData(supabase, tehranToday());
    return NextResponse.json({ ok: true, ...data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "خواندن کدهای تخفیف انجام نشد؛ دوباره تلاش کنید." },
      { status: 503 }
    );
  }
}

/** ساخت کد تخفیف تازه همراه با ثبت در audit log */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = discountInputSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;
  const columns = discountColumns(input);

  if (columns.starts_at && columns.expires_at && new Date(columns.expires_at).getTime() <= new Date(columns.starts_at).getTime()) {
    return NextResponse.json({ ok: false, message: "زمان پایان باید بعد از زمان شروع باشد." }, { status: 400 });
  }

  if (input.appliesTo !== "all") {
    const table = input.appliesTo === "product" ? "products" : "categories";
    const { data: targets, error: targetsError } = await supabase
      .from(table)
      .select("id")
      .in("id", columns.applies_to_ids);
    if (targetsError) {
      return NextResponse.json({ ok: false, message: "بررسی محصولات یا دسته‌های انتخابی انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
    }
    if ((targets?.length ?? 0) !== columns.applies_to_ids.length) {
      return NextResponse.json(
        {
          ok: false,
          message: input.appliesTo === "product"
            ? "برخی از محصول‌های انتخاب‌شده پیدا نشدند؛ دوباره انتخاب کنید."
            : "برخی از دسته‌های انتخاب‌شده پیدا نشدند؛ دوباره انتخاب کنید."
        },
        { status: 400 }
      );
    }
  }

  const { data: existing, error: existingError } = await supabase
    .from("discount_codes")
    .select("id")
    .eq("code", columns.code)
    .maybeSingle();
  if (existingError) {
    return NextResponse.json({ ok: false, message: "بررسی کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (existing) {
    return NextResponse.json(
      { ok: false, message: "این کد تخفیف قبلاً ساخته شده است؛ کد دیگری انتخاب کنید." },
      { status: 409 }
    );
  }

  const { data: inserted, error } = await supabase
    .from("discount_codes")
    .insert({ ...columns, created_by: guard.admin.id })
    .select("*")
    .single();
  if (error || !inserted) {
    if (error?.code === "23505") {
      return NextResponse.json(
        { ok: false, message: "این کد تخفیف قبلاً ساخته شده است؛ کد دیگری انتخاب کنید." },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: false, message: "ثبت کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "create_discount_code",
    "discount_code",
    inserted.id,
    null,
    columns,
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: "کد تخفیف ساخته شد.", code: inserted },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
