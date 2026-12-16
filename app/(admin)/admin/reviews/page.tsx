import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import ReviewsManager from "@/components/admin/ReviewsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "نظرهای محصولات | پنل مدیریت نان تارت" };

export default async function AdminReviewsPage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const { data } = supabase
    ? await supabase
        .from("product_reviews")
        .select("id, product_id, order_id, rating, title, content, status, is_verified_purchase, admin_reply, created_at, products(name), customers(full_name), orders(order_number)")
        .order("created_at", { ascending: false })
        .limit(200)
    : { data: [] };
  return <div className="space-y-5"><h1 className="text-2xl font-extrabold">نظرهای محصولات</h1><ReviewsManager initial={(data ?? []) as any[]} /></div>;
}
