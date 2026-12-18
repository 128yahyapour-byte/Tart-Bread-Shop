import type { DbClient } from "@/lib/db-client";

export type FlourDelivery = {
  id: string;
  delivery_date: string;
  supplier_name: string;
  sack_count: number;
  weight_per_sack: number;
  total_weight: number;
  lot_number: string;
  note: string | null;
  recorded_by: string | null;
  created_at: string;
};

export type FlourData = {
  date: string;
  deliveries: FlourDelivery[];
  totalSacks: number;
  totalWeight: number;
};

/** تاریخ تهران به شکل YYYY-MM-DD و معتبر */
export function isFlourDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00+03:30`);
  if (Number.isNaN(parsed.getTime())) return false;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(parsed) === value;
}

/** تحویل‌های آرد یک روز تهران همراه با جمع کیسه‌ها و وزن کل */
export async function loadFlourData(supabase: DbClient, date: string): Promise<FlourData> {
  const { data, error } = await supabase
    .from("flour_deliveries")
    .select("id, delivery_date, supplier_name, sack_count, weight_per_sack, total_weight, lot_number, note, recorded_by, created_at")
    .eq("delivery_date", date)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error("تحویل‌های آرد این روز بارگذاری نشد؛ اجرای مهاجرت دفتر تحویل آرد را بررسی کنید.");
  }

  const deliveries: FlourDelivery[] = ((data ?? []) as FlourDelivery[]).map((row) => {
    const sackCount = Number(row.sack_count) || 0;
    const weightPerSack = Number(row.weight_per_sack) || 0;
    return {
      id: row.id,
      delivery_date: row.delivery_date,
      supplier_name: row.supplier_name,
      sack_count: sackCount,
      weight_per_sack: weightPerSack,
      total_weight: sackCount * weightPerSack,
      lot_number: row.lot_number,
      note: row.note ?? null,
      recorded_by: row.recorded_by ?? null,
      created_at: row.created_at
    };
  });

  return {
    date,
    deliveries,
    totalSacks: deliveries.reduce((sum, delivery) => sum + delivery.sack_count, 0),
    totalWeight: deliveries.reduce((sum, delivery) => sum + delivery.total_weight, 0)
  };
}
