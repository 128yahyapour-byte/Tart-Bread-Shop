import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";

export const dynamic = "force-dynamic";

function slugify(value: string): string {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-");
}

/** ایجاد دسته */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  if (!name) return NextResponse.json({ ok: false, message: "نام دسته را وارد کنید." }, { status: 400 });

  const { count } = await supabase.from("categories").select("id", { count: "exact", head: true });
  const slug = slugify(body?.slug || name) || `cat-${Date.now().toString(36).slice(-6)}`;

  const { data, error } = await supabase
    .from("categories")
    .insert({
      name,
      slug,
      description: body?.description ? String(body.description) : null,
      sort_order: (count ?? 0) + 1,
      is_active: true
    })
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, message: "ایجاد دسته ناموفق بود: " + error.message }, { status: 500 });

  await logAdminAction(guard.admin.id, "create_category", "category", data.id, null, { name, slug }, requestMeta(request));
  return NextResponse.json({ ok: true, category: data, message: "دسته ساخته شد." });
}

/** ذخیرهٔ ترتیب جدید دسته‌ها (درگ‌اند‌دراپ) */
export async function PUT(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const order: string[] = Array.isArray(body?.order) ? body.order : [];
  if (!order.length) return NextResponse.json({ ok: false, message: "ترتیب ارسال نشده است." }, { status: 400 });

  const before = await supabase.from("categories").select("id, sort_order");
  for (let index = 0; index < order.length; index += 1) {
    await supabase.from("categories").update({ sort_order: index + 1 }).eq("id", order[index]);
  }
  await logAdminAction(guard.admin.id, "reorder_categories", "category", null, before.data, { order }, requestMeta(request));
  return NextResponse.json({ ok: true, message: "ترتیب دسته‌ها ذخیره شد." });
}
