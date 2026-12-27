import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCourierSession } from "@/lib/courier-panel";

export const dynamic = "force-dynamic";

/** ثبت آخرین بازدید پیک تا نشانگر سفارش‌های تازه صفر شود */
export async function POST() {
  const session = await getCourierSession();
  if (!session) return NextResponse.json({ ok: false, message: "نشست پیک معتبر نیست." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  await supabase.from("delivery_persons").update({ last_seen_at: new Date().toISOString() }).eq("id", session.courier.id);
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
