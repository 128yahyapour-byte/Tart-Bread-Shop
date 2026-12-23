import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { faNumber } from "@/lib/money";
import { zodFirstError } from "@/lib/validation";
import {
  DISCOUNT_BATCH_MAX_COUNT,
  DISCOUNT_PREFIX_MAX_LENGTH,
  DISCOUNT_RANDOM_MAX_LENGTH,
  DISCOUNT_RANDOM_MIN_LENGTH,
  isValidDiscountPrefix,
  normalizeDiscountPrefix
} from "@/lib/discount-campaigns";
import { generateDiscountCodes, validateGeneratedCodes } from "@/lib/discount-code-generation";

export const dynamic = "force-dynamic";

const dateString = z.string().datetime({ offset: true, message: "زمان شروع یا پایان معتبر نیست." }).nullable().optional();

const bodySchema = z.object({
  campaignName: z.string().trim().min(2, "نام کمپین را وارد کنید.").max(255, "نام کمپین طولانی است."),
  prefix: z.string().trim().min(1, "پیشوند را وارد کنید.").max(DISCOUNT_PREFIX_MAX_LENGTH, "پیشوند طولانی است."),
  count: z.number().int("تعداد کدها باید عدد صحیح باشد.").min(1, "تعداد کدها باید دست‌کم ۱ باشد.").max(DISCOUNT_BATCH_MAX_COUNT, "حداکثر ۲۰۰ کد در یک دسته مجاز است."),
  length: z.number().int("طول بخش تصادفی باید عدد صحیح باشد.").min(DISCOUNT_RANDOM_MIN_LENGTH, "طول بخش تصادفی دست‌کم ۴ باشد.").max(DISCOUNT_RANDOM_MAX_LENGTH, "طول بخش تصادفی حداکثر ۱۲ باشد."),
  codes: z.array(z.string()).optional(),
  type: z.enum(["percent", "fixed"], { errorMap: () => ({ message: "نوع تخفیف معتبر نیست." }) }),
  value: z.number().int("مقدار تخفیف باید عدد صحیح باشد.").min(1, "مقدار تخفیف باید دست‌کم ۱ باشد.").max(1_000_000_000, "مقدار تخفیف بیش از حد بزرگ است."),
  maxDiscountAmount: z.number().int("سقف تخفیف باید عدد صحیح باشد.").min(1, "سقف تخفیف باید دست‌کم ۱ باشد.").max(1_000_000_000, "سقف تخفیف بیش از حد بزرگ است.").nullable().optional(),
  minOrderAmount: z.number().int("حداقل سفارش باید عدد صحیح باشد.").min(0, "حداقل سفارش نمی‌تواند منفی باشد.").max(9_000_000_000_000_000, "حداقل سفارش بیش از حد بزرگ است.").optional().default(0),
  maxUses: z.number().int("سقف کل استفاده باید عدد صحیح باشد.").min(1, "سقف کل استفاده باید دست‌کم ۱ باشد.").max(1_000_000_000, "سقف کل استفاده بیش از حد بزرگ است.").nullable().optional(),
  maxUsesPerCustomer: z.number().int("سقف هر مشتری باید عدد صحیح باشد.").min(1, "سقف هر مشتری باید دست‌کم ۱ باشد.").max(1000, "سقف هر مشتری بیش از حد بزرگ است.").optional().default(1),
  appliesTo: z.enum(["all", "product", "category"], { errorMap: () => ({ message: "محدودهٔ اعمال تخفیف معتبر نیست." }) }).optional().default("all"),
  appliesToIds: z.array(z.string().uuid("شناسهٔ محصول یا دسته معتبر نیست.")).max(200).optional().default([]),
  firstOrderOnly: z.boolean().optional().default(false),
  newCustomersOnly: z.boolean().optional().default(false),
  vipOnly: z.boolean().optional().default(false),
  startsAt: dateString,
  expiresAt: dateString
});

/** ساخت یک دسته کمپین از کدهای یکتا با قواعد و زمان‌بندی یکسان */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;
  const prefix = normalizeDiscountPrefix(input.prefix);
  if (!isValidDiscountPrefix(prefix)) {
    return NextResponse.json({ ok: false, message: "پیشوند فقط می‌تواند حرف انگلیسی، رقم، - یا _ باشد." }, { status: 400 });
  }
  if (prefix.length + input.length > 50) {
    return NextResponse.json({ ok: false, message: "پیشوند و طول کد با هم بیش از ۵۰ نویسه می‌شود." }, { status: 400 });
  }
  if (input.type === "percent" && input.value > 100) {
    return NextResponse.json({ ok: false, message: "درصد تخفیف نمی‌تواند بیشتر از ۱۰۰ باشد." }, { status: 400 });
  }
  if (input.appliesTo !== "all" && !input.appliesToIds.length) {
    return NextResponse.json(
      { ok: false, message: input.appliesTo === "product" ? "حداقل یک محصول را انتخاب کنید." : "حداقل یک دسته را انتخاب کنید." },
      { status: 400 }
    );
  }

  const startsAt = input.startsAt ? new Date(input.startsAt) : null;
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  if ((startsAt && Number.isNaN(startsAt.getTime())) || (expiresAt && Number.isNaN(expiresAt.getTime()))) {
    return NextResponse.json({ ok: false, message: "زمان شروع یا پایان معتبر نیست." }, { status: 400 });
  }
  if (startsAt && expiresAt && startsAt.getTime() >= expiresAt.getTime()) {
    return NextResponse.json({ ok: false, message: "زمان پایان باید بعد از زمان شروع باشد." }, { status: 400 });
  }

  let codes: string[];
  if (Array.isArray(input.codes)) {
    const validated = validateGeneratedCodes(input.codes, prefix, input.count, input.length);
    if (!validated) {
      return NextResponse.json(
        { ok: false, message: "کدهای پیش‌نمایش معتبر نیستند؛ پیش‌نمایش تازه بگیرید." },
        { status: 400 }
      );
    }
    codes = validated;
  } else {
    const { data: existingRows, error: existingError } = await supabase
      .from("discount_codes")
      .select("code")
      .like("code", `${prefix}%`);
    if (existingError) {
      return NextResponse.json({ ok: false, message: "بررسی کدهای موجود انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
    }
    const existing = new Set<string>((existingRows ?? []).map((row: any) => String(row.code).toUpperCase()));
    codes = generateDiscountCodes(prefix, input.count, input.length, existing);
  }

  const appliesToIds = input.appliesTo === "all" ? null : input.appliesToIds;
  const rows = codes.map((code) => ({
    code,
    title: input.campaignName,
    campaign_name: input.campaignName,
    type: input.type,
    value: input.value,
    max_discount_amount: input.maxDiscountAmount ?? null,
    min_order_amount: input.minOrderAmount ?? 0,
    max_uses: input.maxUses ?? null,
    max_uses_per_customer: input.maxUsesPerCustomer ?? 1,
    applies_to: input.appliesTo,
    applies_to_ids: appliesToIds,
    first_order_only: input.firstOrderOnly,
    new_customers_only: input.newCustomersOnly,
    vip_only: input.vipOnly,
    starts_at: startsAt ? startsAt.toISOString() : null,
    expires_at: expiresAt ? expiresAt.toISOString() : null,
    is_active: true,
    created_by: guard.admin.id
  }));

  const { data: inserted, error } = await supabase
    .from("discount_codes")
    .insert(rows)
    .select("id, code");
  if (error || !(inserted ?? []).length) {
    const raw = (error?.message ?? "").toLowerCase();
    const duplicate = raw.includes("duplicate") || raw.includes("unique");
    return NextResponse.json(
      { ok: false, message: duplicate ? "یکی از کدها قبلاً ساخته شده است؛ پیش‌نمایش تازه بگیرید." : "ساخت دستهٔ کدهای تخفیف انجام نشد؛ دوباره تلاش کنید." },
      { status: duplicate ? 409 : 500 }
    );
  }

  await logAdminAction(
    guard.admin.id,
    "create_discount_campaign",
    "discount_campaign",
    null,
    null,
    {
      campaign_name: input.campaignName,
      prefix,
      count: input.count,
      length: input.length,
      type: input.type,
      value: input.value,
      max_discount_amount: input.maxDiscountAmount ?? null,
      min_order_amount: input.minOrderAmount ?? 0,
      max_uses: input.maxUses ?? null,
      max_uses_per_customer: input.maxUsesPerCustomer ?? 1,
      applies_to: input.appliesTo,
      applies_to_ids: appliesToIds,
      first_order_only: input.firstOrderOnly,
      new_customers_only: input.newCustomersOnly,
      vip_only: input.vipOnly,
      starts_at: startsAt ? startsAt.toISOString() : null,
      expires_at: expiresAt ? expiresAt.toISOString() : null,
      codes
    },
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      message: `${faNumber(codes.length)} کد برای کمپین «${input.campaignName}» ساخته شد.`,
      codes
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
