import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import SettingsForm from "@/components/admin/SettingsForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "تنظیمات | پنل مدیریت نان تارت" };

export default async function AdminSettingsPage() {
  await requireAdmin("admin");
  const supabase = getSupabaseAdmin();
  const { data } = supabase
    ? await supabase.from("settings").select("key, value, group_name").order("group_name")
    : { data: [] };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">تنظیمات</h1>
      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}
      <SettingsForm settings={(data as any[]) ?? []} />
    </div>
  );
}
