import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { tehranToday } from "@/lib/admin/tehran";
import { isQualityDate } from "@/lib/quality";
import QualityManager, { type QualityProduct } from "@/components/admin/QualityManager";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "کنترل کیفیت نان | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

export default async function QualityPage({ searchParams }: { searchParams?: { date?: string } }) {
  await requireAdmin("staff");
  const supabase = getSupabaseAdmin();
  const today = tehranToday();
  const requestedDate = typeof searchParams?.date === "string" ? searchParams.date : "";
  const initialDate = requestedDate && isQualityDate(requestedDate) ? requestedDate : today;
  let products: QualityProduct[] = [];
  let productsError: string | null = null;

  if (supabase) {
    const { data, error } = await supabase
      .from("products")
      .select("id, name")
      .eq("is_active", true)
      .order("name");
    if (error) {
      productsError = "فهرست محصولات فعال بارگذاری نشد؛ دوباره تلاش کنید.";
    } else {
      products = (data ?? []).map((product: any) => ({
        id: product.id,
        name: product.name
      }));
    }
  } else {
    productsError = missingConfigMessage();
  }

  return <QualityManager initialDate={initialDate} products={products} productsError={productsError} />;
}
