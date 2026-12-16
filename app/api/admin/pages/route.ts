import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

const pageSchema = z.object({
  slug: z.string().trim().min(2).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().trim().min(2).max(255),
  content: z.string().trim().min(20).max(50000),
  metaTitle: z.string().trim().max(255).optional().default(""),
  metaDescription: z.string().trim().max(500).optional().default(""),
  isPublished: z.boolean().default(false)
});

const reservedSlugs = new Set(["products", "cart", "checkout", "account", "admin", "api", "blog", "faq", "testimonials", "orders"]);

export async function POST(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const parsed = pageSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: "نشانی، عنوان یا محتوای صفحه معتبر نیست." }, { status: 400 });
  if (reservedSlugs.has(parsed.data.slug)) return NextResponse.json({ ok: false, message: "این نشانی برای بخش دیگری رزرو شده است." }, { status: 409 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const { data, error } = await supabase.from("static_pages").insert({
    slug: parsed.data.slug,
    title: parsed.data.title,
    content: parsed.data.content.replace(/<\/?[a-z][^>]*>/gi, ""),
    meta_title: parsed.data.metaTitle || null,
    meta_description: parsed.data.metaDescription || null,
    is_published: parsed.data.isPublished,
    updated_by: guard.admin.id
  }).select("id").single();
  if (error) return NextResponse.json({ ok: false, message: error.code === "23505" ? "این نشانی قبلاً استفاده شده است." : "ساخت صفحه ناموفق بود." }, { status: error.code === "23505" ? 409 : 500 });
  await logAdminAction(guard.admin.id, "create_static_page", "static_page", data.id, null, { slug: parsed.data.slug, is_published: parsed.data.isPublished }, requestMeta(request));
  return NextResponse.json({ ok: true, message: "صفحه ساخته شد." }, { status: 201 });
}
