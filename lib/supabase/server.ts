import { getDb, type DbClient } from "@/lib/db-client";

/**
 * این فایل دیگر هیچ ارتباطی با Supabase ندارد و فقط برای اینکه ایمپورت‌های
 * موجود (‎@/lib/supabase/server‎) دست‌نخورده بمانند نگه داشته شده است.
 * عملیات واقعی روی Postgres سرور شخصی با lib/db.ts انجام می‌شود.
 *
 * @deprecated از getDb در «@/lib/db-client» استفاده کنید.
 */
export function getSupabaseAdmin(): DbClient | null {
  return getDb();
}

export type SupabaseClient = DbClient;