import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isValidPhone, normalizePhone } from "@/lib/auth/otp";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const phoneSchema = z
  .string({ required_error: "شمارهٔ موبایل پیک را وارد کنید." })
  .transform((value) => normalizePhone(value))
  .refine(isValidPhone, "شمارهٔ موبایل باید ۱۱ رقم و با ۰۹ شروع شود.");

const createSchema = z.object({
  fullName: z.string().trim().min(2, "نام و نام خانوادگی پیک را کامل بنویسید.").max(120, "نام بیش از حد طولانی است."),
  phone: phoneSchema,
  vehicle: z.string().trim().max(60).optional()
});

const updateSchema = z.object({
  id: z.string().uuid("شناسهٔ پیک معتبر نیست."),
  fullName: z.string().trim().min(2, "نام و نام خانوادگی پیک را کامل بنویسید.").max(120).optional(),
  phone: phoneSchema.optional(),
  vehicle: z.string().trim().max(60).optional(),
  isActive: z.boolean().optional()
});

/** فهرست پیک‌های موتوری ثبت‌شده (جدول delivery_persons) */
export async function GET() {
  const guard = await requireApiAdmin("accountant", "orders.view");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data, error } = await supabase
    .from("delivery_persons")
    .select("id, full_name, phone, vehicle, is_active, created_at")
    .order("full_name");
  if (error) return NextResponse.json({ ok: false, message: "فهرست پیک‌ها بارگذاری نشد." }, { status: 500 });
  return NextResponse.json({
    ok: true,
    couriers: (data ?? []).map((row: any) => ({
      id: String(row.id),
      fullName: String(row.full_name ?? ""),
      phone: String(row.phone ?? ""),
      vehicle: row.vehicle ? String(row.vehicle) : null,
      isActive: row.is_active !== false
    }))
  });
}

/** افزودن پیک موتوری تازه */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("accountant", "orders.status");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsed = createSchema.safeParse(await request.json().catch(() => null) ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  const { fullName, phone, vehicle } = parsed.data;

  const { data: existing } = await supabase.from("delivery_persons").select("id").eq("phone", phone).maybeSingle();
  if (existing) {
    return NextResponse.json({ ok: false, message: "این شماره قبلاً برای پیک دیگری ثبت شده است." }, { status: 409 });
  }

  const { data, error } = await supabase
    .from("delivery_persons")
    .insert({ full_name: fullName, phone, vehicle: vehicle || null, is_active: true })
    .select("id")
    .maybeSingle();
  if (error || !data) return NextResponse.json({ ok: false, message: "افزودن پیک ناموفق بود؛ دوباره تلاش کنید." }, { status: 500 });

  await logAdminAction(guard.admin.id, "create_courier", "delivery_person", String(data.id), null, { full_name: fullName, phone, vehicle: vehicle || null }, requestMeta(request));
  return NextResponse.json({ ok: true, message: `پیک «${fullName}» اضافه شد؛ از این پس با همین شماره وارد /courier می‌شود.` });
}

/** ویرایش یا فعال/غیرفعال‌کردن پیک */
export async function PATCH(request: Request) {
  const guard = await requireApiAdmin("accountant", "orders.status");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const parsed = updateSchema.safeParse(await request.json().catch(() => null) ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  const { id, fullName, phone, vehicle, isActive } = parsed.data;

  const { data: current } = await supabase
    .from("delivery_persons")
    .select("id, full_name, phone, vehicle, is_active")
    .eq("id", id)
    .maybeSingle();
  if (!current) return NextResponse.json({ ok: false, message: "پیک پیدا نشد." }, { status: 404 });

  if (phone && phone !== current.phone) {
    const { data: duplicate } = await supabase.from("delivery_persons").select("id").eq("phone", phone).neq("id", id).maybeSingle();
    if (duplicate) return NextResponse.json({ ok: false, message: "این شماره قبلاً برای پیک دیگری ثبت شده است." }, { status: 409 });
  }

  const update: Record<string, unknown> = {};
  if (fullName !== undefined) update.full_name = fullName;
  if (phone !== undefined) update.phone = phone;
  if (vehicle !== undefined) update.vehicle = vehicle || null;
  if (isActive !== undefined) update.is_active = isActive;
  if (Object.keys(update).length === 0) {
    return NextResponse.json({ ok: false, message: "تغییری برای ذخیره فرستاده نشد." }, { status: 400 });
  }

  const { error } = await supabase.from("delivery_persons").update(update).eq("id", id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ تغییرات ناموفق بود." }, { status: 500 });

  await logAdminAction(
    guard.admin.id,
    "update_courier",
    "delivery_person",
    id,
    { full_name: current.full_name, phone: current.phone, vehicle: current.vehicle, is_active: current.is_active },
    update,
    requestMeta(request)
  );
  const message = isActive === false
    ? `پیک «${current.full_name}» غیرفعال شد؛ دیگر نمی‌تواند وارد پنل شود.`
    : isActive === true && current.is_active === false
      ? `پیک «${current.full_name}» دوباره فعال شد.`
      : "اطلاعات پیک ذخیره شد.";
  return NextResponse.json({ ok: true, message });
}
