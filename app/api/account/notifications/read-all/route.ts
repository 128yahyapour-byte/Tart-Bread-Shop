import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** علامت‌زدن همهٔ اعلان‌های خوانده‌نشدهٔ همین مشتری */
export async function POST() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  }

  const { data: updated, error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("user_type", "customer")
    .eq("user_id", session.customer.id)
    .eq("is_read", false)
    .select("id");
  if (error) {
    return NextResponse.json({ ok: false, message: "خوانده‌شدن اعلان‌ها انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }

  const count = (updated ?? []).length;
  return NextResponse.json(
    {
      ok: true,
      count,
      message: count > 0 ? "همهٔ اعلان‌ها خوانده‌شده شد." : "اعلان خوانده‌نشده‌ای ندارید."
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
