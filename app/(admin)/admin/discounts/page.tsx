import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { tehranToday } from "@/lib/admin/tehran";
import { loadDiscountData, type DiscountData } from "@/lib/discount-codes";
import DiscountManager from "@/components/admin/DiscountManager";
import DiscountCampaignManager from "@/components/admin/DiscountCampaignManager";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "مدیریت تخفیف‌ها | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

export default async function AdminDiscountsPage() {
  await requireAdmin("admin");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  let data: DiscountData | null = null;
  let loadError: string | null = null;

  if (!supabase) {
    loadError = missingConfigMessage();
  } else {
    try {
      data = await loadDiscountData(supabase, today);
    } catch (error) {
      loadError = error instanceof Error ? error.message : "خواندن کدهای تخفیف انجام نشد؛ دوباره تلاش کنید.";
    }
  }

  return (
    <div className="space-y-6">
      <DiscountManager initialData={data} initialError={loadError} today={today} />
      <DiscountCampaignManager
        initialCodes={data?.codes ?? []}
        initialProducts={data?.products ?? []}
        initialCategories={data?.categories ?? []}
        initialNow={Date.now()}
        initialError={loadError}
      />
    </div>
  );
}
