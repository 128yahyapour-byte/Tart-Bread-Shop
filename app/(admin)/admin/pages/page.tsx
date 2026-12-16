import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import StaticPagesManager from "@/components/admin/StaticPagesManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "صفحه‌های ثابت | پنل مدیریت نان تارت" };

export default async function AdminStaticPagesPage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const { data } = supabase ? await supabase.from("static_pages").select("id, slug, title, content, meta_title, meta_description, is_published").order("slug") : { data: [] };
  return <div className="space-y-5"><div><h1 className="text-2xl font-extrabold">صفحه‌های ثابت</h1><p className="mt-1 text-sm text-tart-muted">محتوا به‌صورت Markdown امن نمایش داده می‌شود و HTML اجرا نمی‌شود.</p></div><StaticPagesManager initial={(data ?? []) as any[]} /></div>;
}
