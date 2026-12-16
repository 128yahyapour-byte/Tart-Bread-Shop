import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

const patchSchema = z.object({
  title: z.string().trim().min(3).max(500).optional(),
  slug: z.string().trim().min(2).max(500).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).optional(),
  excerpt: z.string().trim().max(500).optional(),
  content: z.string().trim().min(20).max(50000).optional(),
  category: z.string().trim().max(100).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
  coverImage: z.string().trim().max(500).optional(),
  coverImageAlt: z.string().trim().max(255).optional(),
  status: z.enum(["draft", "published", "archived"]).optional(),
  metaTitle: z.string().trim().max(255).optional(),
  metaDescription: z.string().trim().max(500).optional()
});

function cleanMarkdown(content: string): string {
  return content.replace(/<\/?[a-z][^>]*>/gi, "").trim();
}

export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || Object.keys(parsed.data ?? {}).length === 0) return NextResponse.json({ ok: false, message: "تغییری برای ذخیره معتبر نیست." }, { status: 400 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { data: before } = await supabase.from("blog_posts").select("*").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "نوشته پیدا نشد." }, { status: 404 });
  const value = parsed.data;
  const update: Record<string, unknown> = {};
  if (value.title !== undefined) update.title = value.title;
  if (value.slug !== undefined) update.slug = value.slug;
  if (value.excerpt !== undefined) update.excerpt = value.excerpt || null;
  if (value.content !== undefined) {
    update.content = cleanMarkdown(value.content);
    update.reading_time_minutes = Math.max(1, Math.ceil(value.content.split(/\s+/).length / 180));
  }
  if (value.category !== undefined) update.category = value.category || null;
  if (value.tags !== undefined) update.tags = value.tags;
  if (value.coverImage !== undefined) update.cover_image = value.coverImage || null;
  if (value.coverImageAlt !== undefined) update.cover_image_alt = value.coverImageAlt || null;
  if (value.status !== undefined) {
    update.status = value.status;
    update.published_at = value.status === "published" ? before.published_at ?? new Date().toISOString() : before.published_at;
  }
  if (value.metaTitle !== undefined) update.meta_title = value.metaTitle || null;
  if (value.metaDescription !== undefined) update.meta_description = value.metaDescription || null;
  const { error } = await supabase.from("blog_posts").update(update).eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: error.code === "23505" ? "این نشانی قبلاً استفاده شده است." : "ذخیرهٔ نوشته ناموفق بود." }, { status: error.code === "23505" ? 409 : 500 });
  await logAdminAction(guard.admin.id, "update_blog_post", "blog_post", params.id, { slug: before.slug, status: before.status }, update, requestMeta(request));
  return NextResponse.json({ ok: true, message: "نوشته ذخیره شد." });
}

export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { data: before } = await supabase.from("blog_posts").select("id, slug, title").eq("id", params.id).maybeSingle();
  if (!before) return NextResponse.json({ ok: false, message: "نوشته پیدا نشد." }, { status: 404 });
  const { error } = await supabase.from("blog_posts").delete().eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "حذف نوشته ناموفق بود." }, { status: 500 });
  await logAdminAction(guard.admin.id, "delete_blog_post", "blog_post", params.id, before, null, requestMeta(request));
  return NextResponse.json({ ok: true, message: "نوشته حذف شد." });
}
