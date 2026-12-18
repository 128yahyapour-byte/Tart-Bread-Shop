import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { discountColumns, discountInputSchema } from "@/lib/discount-input";

export const dynamic = "force-dynamic";

const selectColumns =
  "id, code, title, description, type, value, max_discount_amount, min_order_amount, max_uses, max_uses_per_customer, used_count, applies_to, applies_to_ids, first_order_only, new_customers_only, vip_only, starts_at, expires_at, is_active, auto_apply, stackable, combine_with_points, combine_with_referral, created_by, created_at";

/** ویرایش کامل کد تخفیف همراه با ثبت در audit log */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ کد تخفیف معتبر نیست." }, { status: 400 });
  }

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

  const { data: before, error: readError } = await supabase
    .from("discount_codes")
    .select(selectColumns)
    .eq("id", idParsed.data)
    .maybeSingle();
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!before) {
    return NextResponse.json({ ok: false, message: "این کد تخفیف پیدا نشد یا قبلاً حذف شده است." }, { status: 404 });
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

  const { data: duplicate, error: duplicateError } = await supabase
    .from("discount_codes")
    .select("id")
    .eq("code", columns.code)
    .neq("id", before.id)
    .maybeSingle();
  if (duplicateError) {
    return NextResponse.json({ ok: false, message: "بررسی کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (duplicate) {
    return NextResponse.json(
      { ok: false, message: "این کد تخفیف قبلاً ساخته شده است؛ کد دیگری انتخاب کنید." },
      { status: 409 }
    );
  }

  const { data: updated, error } = await supabase
    .from("discount_codes")
    .update(columns)
    .eq("id", before.id)
    .select(selectColumns)
    .single();
  if (error || !updated) {
    if (error?.code === "23505") {
      return NextResponse.json(
        { ok: false, message: "این کد تخفیف قبلاً ساخته شده است؛ کد دیگری انتخاب کنید." },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: false, message: "ویرایش کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "update_discount_code",
    "discount_code",
    before.id,
    before,
    columns,
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: "کد تخفیف ویرایش شد.", code: updated },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

/** حذف کد تخفیف همراه با ثبت در audit log */
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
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
    .select(selectColumns)
    .eq("id", idParsed.data)
    .maybeSingle();
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!before) {
    return NextResponse.json({ ok: false, message: "این کد تخفیف پیدا نشد یا قبلاً حذف شده است." }, { status: 404 });
  }

  const { error } = await supabase.from("discount_codes").delete().eq("id", before.id);
  if (error) {
    return NextResponse.json({ ok: false, message: "حذف کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await logAdminAction(
    guard.admin.id,
    "delete_discount_code",
    "discount_code",
    before.id,
    before,
    null,
    requestMeta(request)
  );

  return NextResponse.json(
    { ok: true, message: "کد تخفیف حذف شد." },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
