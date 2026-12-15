import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCustomerSession, revokeAllSessions } from "@/lib/auth/session";
import { zodFirstError, customerPasswordSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** تنظیم/تغییر رمز عبور مشتری؛ بعد از تغییر، سشن‌های دیگر باطل می‌شوند */
export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const newPassword = customerPasswordSchema.safeParse(String(body?.newPassword ?? ""));
  if (!newPassword.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(newPassword.error) }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: customer } = await supabase
    .from("customers")
    .select("id, password_hash")
    .eq("id", session.customer.id)
    .maybeSingle();
  if (!customer) return NextResponse.json({ ok: false, message: "حساب پیدا نشد." }, { status: 404 });

  if (customer.password_hash) {
    const matches = await bcrypt.compare(String(body?.currentPassword ?? ""), customer.password_hash);
    if (!matches) {
      return NextResponse.json({ ok: false, message: "رمز فعلی نادرست است." }, { status: 401 });
    }
  }

  const hash = await bcrypt.hash(newPassword.data, 12);
  const { error } = await supabase.from("customers").update({ password_hash: hash }).eq("id", customer.id);
  if (error) return NextResponse.json({ ok: false, message: "تغییر رمز ناموفق بود." }, { status: 500 });

  await revokeAllSessions(supabase, "customer", customer.id, session.session.id);
  return NextResponse.json({ ok: true, message: "رمز عبور ذخیره شد." });
}
