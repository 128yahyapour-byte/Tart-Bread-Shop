import { dbFrom, dbRpc, isDatabaseConfigured, type DbResult, type QueryBuilder } from "@/lib/db";

/**
 * کلاینت پایگاه‌داده روی Postgres سرور شخصی. کد صفحه‌ها و APIها فقط از این
 * مسیر به داده می‌رسد و هیچ سرویس بیرونی در میان نیست.
 */
export type DbClient = {
  from: (table: string) => QueryBuilder<any>;
  rpc: <T = any>(name: string, params?: Record<string, unknown>) => Promise<DbResult<T>>;
};

let cached: DbClient | null = null;

export function getDb(): DbClient | null {
  if (!isDatabaseConfigured()) return null;
  if (!cached) {
    cached = {
      from: (table: string) => dbFrom(table),
      rpc: <T = any>(name: string, params: Record<string, unknown> = {}) => dbRpc<T>(name, params)
    };
  }
  return cached;
}

export { isDatabaseConfigured };
