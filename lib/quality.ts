import type { DbClient } from "@/lib/db-client";

export const QUALITY_SCORE_FIELDS = [
  { key: "bake_score", label: "پخت و رنگ" },
  { key: "salt_score", label: "نمک" },
  { key: "texture_score", label: "بافت" },
  { key: "weight_score", label: "وزن" }
] as const;

export type QualityScoreKey = (typeof QUALITY_SCORE_FIELDS)[number]["key"];
export const QUALITY_SCORE_VALUES = [1, 2, 3, 4, 5] as const;

export type QualityCheck = {
  id: string;
  check_date: string;
  product_id: string;
  product_name: string;
  bake_score: number;
  salt_score: number;
  texture_score: number;
  weight_score: number;
  average: number;
  note: string | null;
  recorded_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

export type QualityData = {
  date: string;
  checks: QualityCheck[];
  averageScore: number | null;
  count: number;
};

type QualityRow = {
  id: string;
  check_date: string;
  product_id: string;
  bake_score: number;
  salt_score: number;
  texture_score: number;
  weight_score: number;
  note: string | null;
  recorded_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
};

/** میانگین چهار امتیاز یک کنترل کیفیت */
export function qualityCheckAverage(scores: {
  bake_score: number;
  salt_score: number;
  texture_score: number;
  weight_score: number;
}): number {
  const total = Number(scores.bake_score) + Number(scores.salt_score) + Number(scores.texture_score) + Number(scores.weight_score);
  return total / 4;
}

/** تاریخ تهران به شکل YYYY-MM-DD و معتبر */
export function isQualityDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00+03:30`);
  if (Number.isNaN(parsed.getTime())) return false;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(parsed) === value;
}

/** کنترل‌های کیفیت یک روز تهران همراه با نام محصول و میانگین‌ها */
export async function loadQualityData(supabase: DbClient, date: string): Promise<QualityData> {
  const { data, error } = await supabase
    .from("bread_quality_checks")
    .select("id, check_date, product_id, bake_score, salt_score, texture_score, weight_score, note, recorded_by, updated_by, created_at, updated_at")
    .eq("check_date", date)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error("کنترل‌های کیفیت این روز بارگذاری نشد؛ اجرای مهاجرت کنترل کیفیت نان را بررسی کنید.");
  }

  const rows = (data ?? []) as QualityRow[];
  const productIds = [...new Set(rows.map((row) => row.product_id))];
  const productNames = new Map<string, string>();
  if (productIds.length) {
    const { data: products, error: productsError } = await supabase
      .from("products")
      .select("id, name")
      .in("id", productIds);
    if (productsError) {
      throw new Error("نام محصولات کنترل کیفیت بارگذاری نشد؛ دوباره تلاش کنید.");
    }
    for (const product of (products ?? []) as { id: string; name: string }[]) {
      productNames.set(product.id, product.name);
    }
  }

  const checks: QualityCheck[] = rows.map((row) => {
    const scores = {
      bake_score: Number(row.bake_score) || 0,
      salt_score: Number(row.salt_score) || 0,
      texture_score: Number(row.texture_score) || 0,
      weight_score: Number(row.weight_score) || 0
    };
    return {
      id: row.id,
      check_date: row.check_date,
      product_id: row.product_id,
      product_name: productNames.get(row.product_id) ?? "محصول نامشخص",
      ...scores,
      average: Math.round(qualityCheckAverage(scores) * 10) / 10,
      note: row.note ?? null,
      recorded_by: row.recorded_by ?? null,
      updated_by: row.updated_by ?? null,
      created_at: row.created_at,
      updated_at: row.updated_at ?? row.created_at
    };
  });

  const totalScore = checks.reduce((sum, check) => sum + check.bake_score + check.salt_score + check.texture_score + check.weight_score, 0);
  const averageScore = checks.length ? Math.round((totalScore / (checks.length * 4)) * 10) / 10 : null;

  return { date, checks, averageScore, count: checks.length };
}
