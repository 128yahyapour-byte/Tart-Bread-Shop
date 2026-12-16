import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import TestimonialsManager from "@/components/admin/TestimonialsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "بازخورد مشتریان | پنل مدیریت نان تارت" };

export default async function AdminTestimonialsPage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const { data } = supabase
    ? await supabase.from("testimonials").select("id, customer_name, rating, content, status, is_featured, created_at").order("created_at", { ascending: false })
    : { data: [] };
  return <div className="space-y-5"><h1 className="text-2xl font-extrabold">بازخورد مشتریان</h1><TestimonialsManager initial={(data ?? []) as any[]} /></div>;
}
