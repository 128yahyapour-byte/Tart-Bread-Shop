import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

let cached: SupabaseClient | null = null;

/**
 * کلاینت سمت سرور با نقش سرویس — فقط در API Routes و Server Components.
 * همهٔ نوشتن‌ها (سفارش، احراز هویت، پنل) از این مسیر می‌گذرد و RLS را دور می‌زند؛
 * دسترسی نقش‌ها در کد سرور اعمال می‌شود (مدل احراز هویت سفارشی با سشن خودمان).
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!env.supabaseUrl || !env.supabaseServiceKey) return null;
  if (!cached) {
    cached = createClient(env.supabaseUrl, env.supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
  }
  return cached;
}
