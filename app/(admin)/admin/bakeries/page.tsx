import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { tehranToday } from "@/lib/admin/tehran";
import {
  BAKERY_BREADS,
  BAKERY_DAYS,
  bakeryIsOpenNow,
  bakeryLicenseValid,
  bakeryTodayHours,
  formatBakeryHours,
  loadBakeries,
  productStockState,
  type Bakery
} from "@/lib/bakeries";
import BakeriesManager, { type BakeryListItem } from "@/components/admin/BakeriesManager";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "نانوایی‌های کاشمر | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

export default async function AdminBakeriesPage() {
  await requireAdmin("staff", "bakeries.view");

  let bakeries: Bakery[] = [];
  let loadError = "";
  try {
    bakeries = await loadBakeries();
  } catch (error) {
    loadError =
      error instanceof Error
        ? error.message
        : "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید.";
  }

  const pendingBySlug: Record<string, number> = {};
  let pendingError = "";
  if (!loadError) {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      pendingError = "پایگاه‌داده متصل نیست؛ درخواست‌های عمدهٔ در انتظار نمایش داده نمی‌شوند.";
    } else {
      const { data, error } = await supabase.from("b2b_requests").select("bakery_slug").eq("status", "new");
      if (error) {
        pendingError = "درخواست‌های عمدهٔ در انتظار بارگذاری نشد؛ دوباره تلاش کنید.";
      } else {
        for (const row of data ?? []) {
          const slug = String((row as { bakery_slug?: string }).bakery_slug ?? "");
          if (slug) pendingBySlug[slug] = (pendingBySlug[slug] ?? 0) + 1;
        }
      }
    }
  }

  const today = tehranToday();
  const now = new Date();
  const items: BakeryListItem[] = bakeries.map((bakery) => {
    const todayHours = bakeryTodayHours(bakery, now);
    return {
      bakery,
      todayLabel: todayHours.label,
      todayHours: formatBakeryHours(todayHours.hours),
      isOpenNow: bakeryIsOpenNow(bakery, now),
      productCount: bakery.products.length,
      outOfStock: bakery.products.filter((product) => productStockState(product) === "out").length,
      licenseValid: bakeryLicenseValid(bakery, today),
      pendingRequests: pendingBySlug[bakery.slug] ?? 0
    };
  });

  return (
    <BakeriesManager
      initialItems={items}
      loadError={loadError}
      pendingError={pendingError}
      breadOptions={BAKERY_BREADS}
      dayOptions={BAKERY_DAYS}
    />
  );
}
