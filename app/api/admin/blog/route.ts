import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

const postSchema = z.object({
  title: z.string().trim().min(3).max(500),
  slug: z.string().trim().min(2).max(500).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  excerpt: z.string().trim().max(500).optional().default(""),
  content: z.string().trim().min(20).max(50000),
  category: z.string().trim().max(100).optional().default("مجله"),
  tags: z.array(z.string().trim().min(1).max(50)).max(20).optional().default([]),
  coverImage: z.string().trim().max(500).optional().default(""),
  coverImageAlt: z.string().trim().max(255).optional().default(""),
  status: z.enum(["draft", "published", "archived"]),
  metaTitle: z.string().trim().max(255).optional().default(""),
  metaDescription: z.string().trim().max(500).optional().default("")
});

function cleanMarkdown(content: string): string {
  return content.replace(/<\/?[a-z][^>]*>/gi, "").trim();
}

export async function POST(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const parsed = postSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: "عنوان، نشانی، متن یا وضعیت نوشته معتبر نیست." }, { status: 400 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const value = parsed.data;
  const { data, error } = await supabase.from("blog_posts").insert({
    title: value.title,
    slug: value.slug,
    excerpt: value.excerpt || null,
    content: cleanMarkdown(value.content),
    category: value.category || null,
    tags: value.tags,
    cover_image: value.coverImage || null,
    cover_image_alt: value.coverImageAlt || null,
    status: value.status,
    published_at: value.status === "published" ? new Date().toISOString() : null,
    reading_time_minutes: Math.max(1, Math.ceil(value.content.split(/\s+/).length / 180)),
    meta_title: value.metaTitle || null,
    meta_description: value.metaDescription || null,
    author_id: guard.admin.id
  }).select("id, slug").single();
  if (error) return NextResponse.json({ ok: false, message: error.code === "23505" ? "این نشانی قبلاً استفاده شده است." : "ذخیرهٔ نوشته ناموفق بود." }, { status: error.code === "23505" ? 409 : 500 });
  await logAdminAction(guard.admin.id, "create_blog_post", "blog_post", data.id, null, { slug: data.slug, status: value.status }, requestMeta(request));
  return NextResponse.json({ ok: true, id: data.id, message: "نوشته ساخته شد." }, { status: 201 });
}
