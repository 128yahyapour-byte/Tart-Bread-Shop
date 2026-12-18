import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage } from "@/lib/env";
import { tehranToday } from "@/lib/admin/tehran";
import { bakeryIsOpenNow, bakeryTodayHours, breadLabel, faDigits, formatBakeryHours } from "@/lib/bakeries";
import { getBakerySession, type B2BStatus } from "@/lib/bakery-panel";
import BakeryLogin from "@/components/bakery/BakeryLogin";
import BakeryPanel, { type PanelBakery, type PanelProduct, type PanelRequest } from "@/components/bakery/BakeryPanel";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "پنل نانوایی | نان تارت کاشمر",
  robots: { index: false, follow: false }
};

function parseItems(raw: unknown): { name: string; quantity: number }[] {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((item) => {
      const row = item as { name?: unknown; quantity?: unknown };
      const name = typeof row?.name === "string" ? row.name : "";
      const quantity = Number(row?.quantity);
      if (!name || !Number.isFinite(quantity) || quantity <= 0) return null;
      return { name, quantity: Math.floor(quantity) };
    })
    .filter((item): item is { name: string; quantity: number } => item !== null);
}

export default async function BakeryPanelPage() {
  const session = await getBakerySession();
  if (!session) {
    return <BakeryLogin />;
  }

  const today = tehranToday();
  const { bakery } = session;
  const todayHours = bakeryTodayHours(bakery);

  const panelBakery: PanelBakery = {
    slug: bakery.slug,
    name: bakery.name,
    owner: bakery.owner,
    todayLabel: todayHours.label,
    todayHoursText: formatBakeryHours(todayHours.hours),
    openNow: bakeryIsOpenNow(bakery),
    hours: bakery.hours
  };
  const products: PanelProduct[] = bakery.products.map((product) => ({
    name: product.name,
    breadLabel: breadLabel(product.bread),
    stock: product.stock,
    wholesaleCapacity: product.wholesaleCapacity,
    wholesalePrice: product.wholesalePrice
  }));

  const supabase = getSupabaseAdmin();
  let requests: PanelRequest[] = [];
  let dbError: string | null = null;

  if (supabase) {
    const { data, error } = await supabase
      .from("b2b_requests")
      .select(
        "id, tracking_code, contact_name, business_name, phone, items, delivery_method, delivery_date, status, created_at, updated_at"
      )
      .eq("bakery_slug", bakery.slug)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      dbError = "فهرست درخواست‌های عمده‌فروشی بارگذاری نشد؛ دوباره تلاش کنید.";
    } else {
      requests = (data ?? []).map((row: any) => ({
        id: String(row.id),
        trackingCode: String(row.tracking_code ?? ""),
        contactName: String(row.contact_name ?? ""),
        businessName: String(row.business_name ?? ""),
        items: parseItems(row.items),
        deliveryMethod: row.delivery_method === "courier" ? "courier" : "pickup",
        deliveryDate: String(row.delivery_date ?? ""),
        status: (String(row.status ?? "new") as B2BStatus),
        createdAt: String(row.created_at ?? "")
      }));
    }
  } else {
    dbError = missingConfigMessage();
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Link
          href="/bakery/weekly"
          className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
        >
          برنامهٔ هفتهٔ آینده ←
        </Link>
      </div>
      <BakeryPanel
        bakery={panelBakery}
        products={products}
        requests={requests}
        dbError={dbError}
        today={today}
        todayFa={faDigits(today)}
      />
    </div>
  );
}
