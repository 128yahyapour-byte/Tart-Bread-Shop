import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { loadDiscountDetail, type DiscountDetailData } from "@/lib/discount-detail";
import DiscountDetailView from "@/components/admin/DiscountDetailView";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "جزئیات کد تخفیف | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function AdminDiscountDetailPage({ params }: { params: { id: string } }) {
  await requireAdmin("admin");
  if (!UUID_PATTERN.test(params.id)) notFound();
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return (
      <div className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-6 text-sm leading-7 text-tart-brown">
        {missingConfigMessage()}
      </div>
    );
  }

  let detail: DiscountDetailData | null = null;
  let error: string | null = null;
  try {
    detail = await loadDiscountDetail(supabase, params.id);
  } catch (loadError) {
    error = loadError instanceof Error ? loadError.message : "جزئیات کد تخفیف بارگذاری نشد.";
  }
  if (!detail && !error) notFound();

  return <DiscountDetailView initialDetail={detail} loadError={error} />;
}
