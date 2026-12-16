import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import BlogPostEditor from "@/components/admin/BlogPostEditor";

export const dynamic = "force-dynamic";
export default async function EditBlogPostPage({ params }: { params: { id: string } }) {
  await requireAdmin("admin");
  const supabase = getSupabaseAdmin();
  const { data } = supabase ? await supabase.from("blog_posts").select("*").eq("id", params.id).maybeSingle() : { data: null };
  if (!data) notFound();
  return <div className="space-y-5"><Link href="/admin/blog" className="text-sm font-bold text-tart-red-dark">بازگشت به مجله</Link><h1 className="text-2xl font-extrabold">ویرایش نوشته</h1><BlogPostEditor post={data as any} /></div>;
}
