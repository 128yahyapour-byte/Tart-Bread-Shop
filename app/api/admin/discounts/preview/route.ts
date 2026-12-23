import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { zodFirstError } from "@/lib/validation";
import {
  DISCOUNT_BATCH_MAX_COUNT,
  DISCOUNT_PREFIX_MAX_LENGTH,
  DISCOUNT_RANDOM_MAX_LENGTH,
  DISCOUNT_RANDOM_MIN_LENGTH,
  isValidDiscountPrefix,
  normalizeDiscountPrefix
} from "@/lib/discount-campaigns";
import { generateDiscountCodes } from "@/lib/discount-code-generation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  prefix: z.string().trim().min(1, "پیشوند را وارد کنید.").max(DISCOUNT_PREFIX_MAX_LENGTH, "پیشوند طولانی است."),
  count: z.number().int("تعداد کدها باید عدد صحیح باشد.").min(1, "تعداد کدها باید دست‌کم ۱ باشد.").max(DISCOUNT_BATCH_MAX_COUNT, "حداکثر ۲۰۰ کد در یک دسته مجاز است."),
  length: z.number().int("طول بخش تصادفی باید عدد صحیح باشد.").min(DISCOUNT_RANDOM_MIN_LENGTH, "طول بخش تصادفی دست‌کم ۴ باشد.").max(DISCOUNT_RANDOM_MAX_LENGTH, "طول بخش تصادفی حداکثر ۱۲ باشد.")
});

/** پیش‌نمایش کدهای یک کمپین بدون ذخیره در پایگاه‌داده */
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
  const prefix = normalizeDiscountPrefix(parsed.data.prefix);
  if (!isValidDiscountPrefix(prefix)) {
    return NextResponse.json(
      { ok: false, message: "پیشوند فقط می‌تواند حرف انگلیسی، رقم، - یا _ باشد." },
      { status: 400 }
    );
  }
  if (prefix.length + parsed.data.length > 50) {
    return NextResponse.json({ ok: false, message: "پیشوند و طول کد با هم بیش از ۵۰ نویسه می‌شود." }, { status: 400 });
  }

  const { data: existingRows, error } = await supabase
    .from("discount_codes")
    .select("code")
    .like("code", `${prefix}%`);
  if (error) {
    return NextResponse.json({ ok: false, message: "بررسی کدهای موجود انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  const existing = new Set<string>((existingRows ?? []).map((row: any) => String(row.code).toUpperCase()));

  try {
    const codes = generateDiscountCodes(prefix, parsed.data.count, parsed.data.length, existing);
    return NextResponse.json({ ok: true, prefix, codes }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "ساخت کدها انجام نشد؛ دوباره تلاش کنید." },
      { status: 503 }
    );
  }
}
