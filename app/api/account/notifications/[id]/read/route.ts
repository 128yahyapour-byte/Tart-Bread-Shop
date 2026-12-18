import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** علامت‌زدن یک اعلانِ همین مشتری به‌عنوان خوانده‌شده */
export async function POST(_request: Request, { params }: { params: { id: string } }) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  }
  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) {
    return NextResponse.json({ ok: false, message: "شناسهٔ اعلان معتبر نیست." }, { status: 400 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  }

  const { data: updated, error } = await supabase
    .from("notifications")
    .update({ is_read: true, read_at: new Date().toISOString() })
    .eq("id", idParsed.data)
    .eq("user_type", "customer")
    .eq("user_id", session.customer.id)
    .select("id");
  if (error) {
    return NextResponse.json({ ok: false, message: "علامت‌گذاری اعلان انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!(updated ?? []).length) {
    return NextResponse.json({ ok: false, message: "اعلان پیدا نشد." }, { status: 404 });
  }

  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
