import { NextResponse } from "next/server";
import { getDb } from "@/lib/db-client";
import { isDatabaseConfigured } from "@/lib/db";

export const dynamic = "force-dynamic";

/** بررسی سلامت: وضعیت اتصال پایگاه‌داده برای مانیتورینگ */
export async function GET() {
  const db = getDb();
  let database: "ok" | "not-configured" | "error" = "not-configured";
  if (db) {
    const { error } = await db.from("settings").select("key").limit(1);
    database = error ? "error" : "ok";
  }
  return NextResponse.json({
    ok: true,
    database,
    databaseConfigured: isDatabaseConfigured(),
    time: new Date().toISOString()
  });
}
