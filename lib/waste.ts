import type { DbClient } from "@/lib/db-client";

export const WASTE_REASONS = ["سوخته", "خمیر", "بیات", "مرجوعی", "شکسته"] as const;
export type WasteReason = (typeof WASTE_REASONS)[number];

export type WasteEntry = {
  id: string;
  waste_date: string;
  product_id: string;
  product_name: string;
  quantity: number;
  reason: string;
  note: string | null;
  unit_price: number;
  estimated_value: number;
  recorded_by: string | null;
  created_at: string;
};

export type WasteData = {
  date: string;
  entries: WasteEntry[];
  totalPieces: number;
  totalValue: number;
};

type WasteRow = {
  id: string;
  waste_date: string;
  product_id: string;
  quantity: number;
  reason: string;
  note: string | null;
  unit_price: number;
  recorded_by: string | null;
  created_at: string;
};

/** تاریخ تهران به شکل YYYY-MM-DD و معتبر */
export function isWasteDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00+03:30`);
  if (Number.isNaN(parsed.getTime())) return false;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(parsed) === value;
}

/** ردیف‌های ضایعات یک روز تهران همراه با نام محصول و برآورد تومانی */
export async function loadWasteData(supabase: DbClient, date: string): Promise<WasteData> {
  const { data, error } = await supabase
    .from("bread_waste_entries")
    .select("id, waste_date, product_id, quantity, reason, note, unit_price, recorded_by, created_at")
    .eq("waste_date", date)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error("ضایعات این روز بارگذاری نشد؛ اجرای مهاجرت ضایعات نان را بررسی کنید.");
  }

  const rows = (data ?? []) as WasteRow[];
  const productIds = [...new Set(rows.map((row) => row.product_id))];
  const productNames = new Map<string, string>();
  if (productIds.length) {
    const { data: products, error: productsError } = await supabase
      .from("products")
      .select("id, name")
      .in("id", productIds);
    if (productsError) {
      throw new Error("نام محصولات ضایعات بارگذاری نشد؛ دوباره تلاش کنید.");
    }
    for (const product of (products ?? []) as { id: string; name: string }[]) {
      productNames.set(product.id, product.name);
    }
  }

  const entries: WasteEntry[] = rows.map((row) => {
    const quantity = Number(row.quantity) || 0;
    const unitPrice = Number(row.unit_price) || 0;
    return {
      id: row.id,
      waste_date: row.waste_date,
      product_id: row.product_id,
      product_name: productNames.get(row.product_id) ?? "محصول نامشخص",
      quantity,
      reason: row.reason,
      note: row.note ?? null,
      unit_price: unitPrice,
      estimated_value: quantity * unitPrice,
      recorded_by: row.recorded_by ?? null,
      created_at: row.created_at
    };
  });

  return {
    date,
    entries,
    totalPieces: entries.reduce((sum, entry) => sum + entry.quantity, 0),
    totalValue: entries.reduce((sum, entry) => sum + entry.estimated_value, 0)
  };
}
