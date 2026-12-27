import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import FaqManager from "@/components/admin/FaqManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "پرسش‌های متداول | پنل مدیریت نان تارت" };

export default async function AdminFaqsPage() {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const { data } = supabase ? await supabase.from("faqs").select("id, question, answer, category, is_active, sort_order").order("sort_order") : { data: [] };
  return <div className="space-y-5"><h1 className="text-2xl font-extrabold">سؤال‌های پرتکرار</h1><FaqManager initial={(data ?? []) as any[]} /></div>;
}
