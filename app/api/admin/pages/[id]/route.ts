import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  title: z.string().trim().min(2).max(255).optional(),
  content: z.string().trim().min(20).max(50000).optional(),
  metaTitle: z.string().trim().max(255).optional(),
  metaDescription: z.string().trim().max(500).optional(),
  isPublished: z.boolean().optional()
});

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) return NextResponse.json({ ok: false, message: "تغییری برای ذخیره معتبر نیست." }, { status: 400 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { data: before } = await supabase.from("static_pages").select("*").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "صفحه پیدا نشد." }, { status: 404 });
  const value = parsed.data;
  const update: Record<string, unknown> = { updated_by: guard.admin.id, updated_at: new Date().toISOString() };
  if (value.slug !== undefined) update.slug = value.slug;
  if (value.title !== undefined) update.title = value.title;
  if (value.content !== undefined) update.content = value.content.replace(/<\/?[a-z][^>]*>/gi, "");
  if (value.metaTitle !== undefined) update.meta_title = value.metaTitle || null;
  if (value.metaDescription !== undefined) update.meta_description = value.metaDescription || null;
  if (value.isPublished !== undefined) update.is_published = value.isPublished;
  const { error } = await supabase.from("static_pages").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: error.code === "23505" ? "این نشانی قبلاً استفاده شده است." : "ذخیرهٔ صفحه ناموفق بود." }, { status: error.code === "23505" ? 409 : 500 });
  await logAdminAction(guard.admin.id, "update_static_page", "static_page", params.id, { slug: before.slug }, update, requestMeta(request));
  return NextResponse.json({ ok: true, message: "صفحه ذخیره شد." });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { data: before } = await supabase.from("static_pages").select("id, slug, title").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "صفحه پیدا نشد." }, { status: 404 });
  const { error } = await supabase.from("static_pages").delete().eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "حذف صفحه ناموفق بود." }, { status: 500 });
  await logAdminAction(guard.admin.id, "delete_static_page", "static_page", params.id, before, null, requestMeta(request));
  return NextResponse.json({ ok: true, message: "صفحه حذف شد." });
}
