import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { faNumber } from "@/lib/money";
import { notifyWaitingCustomers, type WaitlistProduct } from "@/lib/waitlist";
import { tehranToday } from "@/lib/admin/tehran";

export const dynamic = "force-dynamic";

const bulkSchema = z
  .object({
    ids: z
      .array(z.string().uuid("شناسهٔ محصول معتبر نیست."), { invalid_type_error: "محصول‌های انتخابی معتبر نیستند." })
      .min(1, "دست‌کم یک محصول را انتخاب کنید.")
      .max(100, "حداکثر ۱۰۰ محصول را می‌توان یک‌جا تغییر داد."),
    price: z
      .number({ invalid_type_error: "قیمت باید عدد صحیح باشد." })
      .int("قیمت باید عدد صحیح باشد.")
      .min(0, "قیمت نمی‌تواند منفی باشد؛ صفر یعنی قیمت روز.")
      .max(1_000_000_000_000, "قیمت بیش از حد مجاز است.")
      .optional(),
    dailyStock: z
      .number({ invalid_type_error: "سقف موجودی روزانه باید عدد صحیح باشد." })
      .int("سقف موجودی روزانه باید عدد صحیح باشد.")
      .min(0, "سقف موجودی روزانه نمی‌تواند منفی باشد؛ صفر یعنی نامحدود.")
      .max(1_000_000, "سقف موجودی روزانه بیش از حد مجاز است.")
      .optional(),
    isActive: z
      .boolean({ invalid_type_error: "وضعیت فعال‌بودن محصول معتبر نیست." })
      .optional()
  })
  .superRefine((value, ctx) => {
    if (value.price === undefined && value.dailyStock === undefined && value.isActive === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["price"],
        message: "دست‌کم یکی از قیمت، سقف موجودی روزانه یا وضعیت فعال را برای تغییر انتخاب کنید."
      });
    }
  });

/** تغییر دسته‌ای قیمت، سقف موجودی روزانه یا فعال‌بودن چند محصول */
export async function PATCH(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bulkSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;
  const ids = [...new Set(input.ids)];

  const changes: Record<string, unknown> = {};
  if (input.price !== undefined) changes.price = input.price;
  if (input.dailyStock !== undefined) changes.daily_stock = input.dailyStock;
  if (input.isActive !== undefined) changes.is_active = input.isActive;

  const { data: beforeRows, error: readError } = await supabase
    .from("products")
    .select("*")
    .in("id", ids);
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن محصول‌های انتخابی انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  const before = (beforeRows ?? []) as Record<string, unknown>[];
  if (before.length !== ids.length) {
    return NextResponse.json(
      { ok: false, message: "برخی از محصول‌های انتخاب‌شده پیدا نشدند؛ فهرست را تازه کنید و دوباره انتخاب کنید." },
      { status: 404 }
    );
  }

  const { error } = await supabase.from("products").update(changes).in("id", ids);
  if (error) {
    return NextResponse.json({ ok: false, message: "تغییر دسته‌ای محصولات انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  }

  await Promise.all(
    before.map((product) =>
      logAdminAction(
        guard.admin.id,
        "bulk_update_product",
        "product",
        String(product.id ?? ""),
        product,
        changes,
        requestMeta(request)
      )
    )
  );

  if (input.dailyStock !== undefined) {
    const today = tehranToday();
    for (const product of before) {
      try {
        await notifyWaitingCustomers(supabase, { ...product, ...changes } as WaitlistProduct, today);
      } catch {
        // خطای اطلاع‌رسانی به منتظران نباید ذخیرهٔ تغییر دسته‌ای را ناموفق کند.
      }
    }
  }

  return NextResponse.json(
    {
      ok: true,
      count: ids.length,
      message: `تغییر دسته‌ای برای ${faNumber(ids.length)} محصول ذخیره شد.`
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
