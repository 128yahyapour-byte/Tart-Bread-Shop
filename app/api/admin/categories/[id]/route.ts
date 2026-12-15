import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

/** ویرایش دسته */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: before } = await supabase.from("categories").select("*").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "دسته پیدا نشد." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const update: Record<string, unknown> = {};
  if (body?.name !== undefined) update.name = String(body.name).trim();
  if (body?.description !== undefined) update.description = body.description ? String(body.description) : null;
  if (body?.isActive !== undefined) update.is_active = Boolean(body.isActive);

  const { error } = await supabase.from("categories").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ دسته ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "update_category", "category", params.id, before, update, requestMeta(request));
  return NextResponse.json({ ok: true, message: "دسته ذخیره شد." });
}

/** حذف دسته (محصولات بدون دسته می‌شوند) */
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: before } = await supabase.from("categories").select("*").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "دسته پیدا نشد." }, { status: 404 });

  const { error } = await supabase.from("categories").delete().eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "حذف دسته ناموفق بود." }, { status: 500 });

  await logAdminAction(guard.admin.id, "delete_category", "category", params.id, before, null, requestMeta(request));
  return NextResponse.json({ ok: true, message: "دسته حذف شد." });
}
