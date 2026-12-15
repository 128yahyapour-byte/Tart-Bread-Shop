import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** اقدام مدیر روی مشتری: مسدود/آزاد، ویژه، ویرایش، یادداشت داخلی */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: before } = await supabase.from("customers").select("*").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "مشتری پیدا نشد." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const update: Record<string, unknown> = {};
  if (body?.is_blocked !== undefined) update.is_blocked = Boolean(body.is_blocked);
  if (body?.is_vip !== undefined) update.is_vip = Boolean(body.is_vip);
  if (body?.notes !== undefined) update.notes = String(body.notes).slice(0, 2000) || null;
  if (body?.full_name !== undefined && String(body.full_name).trim().length >= 2) update.full_name = String(body.full_name).trim();

  const { error } = await supabase.from("customers").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ مشتری ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "update_customer", "customer", params.id, before, update, requestMeta(request));

  let message = "ذخیره شد.";
  if (update.is_blocked === true) message = "مشتری مسدود شد.";
  else if (update.is_blocked === false) message = "مسدودی مشتری برداشته شد.";
  else if (update.is_vip === true) message = "مشتری ویژه شد.";
  else if (update.is_vip === false) message = "وضعیت ویژه برداشته شد.";
  return NextResponse.json({ ok: true, message });
}
