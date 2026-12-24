import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { parseAnnouncementItems, validateAnnouncementItems } from "@/lib/announcements";

export const dynamic = "force-dynamic";

/**
 * ذخیرهٔ فهرست اطلاعیه‌های نوار فروشگاه (فقط مدیر و بالاتر).
 * اعتبارسنجی متن، نوع، تاریخ‌ها و پیوند روی سرور انجام می‌شود و تغییر در
 * audit log ثبت می‌شود؛ داده در همان تنظیم `announcement` می‌نشیند و جدول
 * تازه‌ای لازم نیست.
 */
export async function PATCH(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, message: "درخواست معتبر نیست." }, { status: 400 });
  }

  const validation = validateAnnouncementItems((body as Record<string, unknown>).items);
  if (!validation.ok) return NextResponse.json({ ok: false, message: validation.message }, { status: 400 });

  const { data: before, error: beforeError } = await supabase
    .from("settings")
    .select("key, value")
    .eq("key", "announcement")
    .maybeSingle();
  if (beforeError) {
    return NextResponse.json({ ok: false, message: "خواندن تنظیمات اطلاعیه انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }

  const { error } = await supabase.from("settings").upsert({
    key: "announcement",
    value: { items: validation.items },
    group_name: "general",
    updated_by: guard.admin.id,
    updated_at: new Date().toISOString()
  });
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ اطلاعیه انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });

  await logAdminAction(
    guard.admin.id,
    "update_announcement",
    "setting",
    null,
    { key: "announcement", items: parseAnnouncementItems(before?.value ?? null) },
    { key: "announcement", items: validation.items },
    requestMeta(request)
  );

  return NextResponse.json({
    ok: true,
    items: validation.items,
    message: validation.items.length
      ? "اطلاعیه‌های فروشگاه ذخیره شد."
      : "همهٔ اطلاعیه‌ها پاک شدند؛ نوار اطلاعیه در فروشگاه نمایش داده نمی‌شود."
  });
}
