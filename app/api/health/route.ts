import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

export const dynamic = "force-dynamic";

/** بررسی سلامت: وضعیت اتصال پایگاه‌داده برای پیش‌نمایش و مانیتورینگ */
export async function GET() {
  const supabase = getSupabaseAdmin();
  let database: "ok" | "not-configured" | "error" = "not-configured";
  if (supabase) {
    const { error } = await supabase.from("settings").select("key").limit(1);
    database = error ? "error" : "ok";
  }
  return NextResponse.json({
    ok: true,
    database,
    supabaseConfigured: isSupabaseConfigured(),
    time: new Date().toISOString()
  });
}
