import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** ذخیرهٔ یک کلید تنظیمات (فقط مدیر و بالاتر) */
export async function PATCH(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const key = String(body?.key ?? "").trim();
  let value = body?.value;
  const group = String(body?.group ?? "general");
  if (!key || value === undefined || value === null) {
    return NextResponse.json({ ok: false, message: "کلید و مقدار تنظیم لازم است." }, { status: 400 });
  }
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      /* رشتهٔ ساده بماند */
    }
  }

  const { data: before } = await supabase.from("settings").select("key, value").eq("key", key).maybeSingle();
  const { error } = await supabase
    .from("settings")
    .upsert({ key, value, group_name: group, updated_by: guard.admin.id, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ تنظیم ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "update_setting", "setting", null, before, { key, value }, requestMeta(request));
  return NextResponse.json({ ok: true, message: `تنظیم «${key}» ذخیره شد.` });
}
