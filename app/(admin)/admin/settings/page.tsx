import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured, missingConfigMessage } from "@/lib/env";
import { requireAdmin } from "@/lib/auth/admin";
import { loadBakerySettings } from "@/lib/bakeries";
import SettingsForm from "@/components/admin/SettingsForm";
import WholesaleSettingsManager from "@/components/admin/WholesaleSettingsManager";
import AnnouncementsManager from "@/components/admin/AnnouncementsManager";
import { loadAnnouncementItems, type AnnouncementItem } from "@/lib/announcements";

export const dynamic = "force-dynamic";
export const metadata = { title: "تنظیمات | پنل مدیریت نان تارت" };

export default async function AdminSettingsPage() {
  await requireAdmin("admin");
  const supabase = getSupabaseAdmin();
  const [{ data }, { data: zones }] = supabase
    ? await Promise.all([
        supabase.from("settings").select("key, value, group_name").order("group_name"),
        supabase.from("delivery_zones").select("id, name, cash_on_delivery_enabled").eq("is_active", true).order("sort_order")
      ])
    : [{ data: [] }, { data: [] }];

  let announcementItems: AnnouncementItem[] = [];
  if (supabase) {
    try {
      announcementItems = await loadAnnouncementItems(supabase);
    } catch {
      announcementItems = [];
    }
  }

  let bakerySettings = null as Awaited<ReturnType<typeof loadBakerySettings>> | null;
  let bakerySettingsError = "";
  try {
    bakerySettings = await loadBakerySettings();
  } catch (error) {
    bakerySettingsError =
      error instanceof Error
        ? error.message
        : "تنظیمات عمده‌فروشی بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید.";
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">تنظیمات</h1>
      {!isSupabaseConfigured() && (
        <p className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{missingConfigMessage()}</p>
      )}
      <AnnouncementsManager initialItems={announcementItems} />
      <WholesaleSettingsManager initial={bakerySettings} initialError={bakerySettingsError} />
      <SettingsForm
        settings={(data as any[]) ?? []}
        deliveryZones={(zones as any[]) ?? []}
      />
    </div>
  );
}
