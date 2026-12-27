import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getAdminSession } from "@/lib/auth/session";
import { getCourierSession } from "@/lib/courier-panel";
import { readStoredFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** عکس اثبات تحویل فقط برای مدیر پنل یا پیک همان سفارش */
export async function GET(_request: Request, { params }: { params: { orderId: string } }) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, delivery_person_id, delivery_proof_path")
    .eq("id", params.orderId)
    .maybeSingle();
  if (!order || !order.delivery_proof_path) {
    return NextResponse.json({ ok: false, message: "عکس تحویلی برای این سفارش ثبت نشده است." }, { status: 404 });
  }

  const admin = await getAdminSession(false);
  let allowed = Boolean(admin);
  if (!allowed) {
    const courier = await getCourierSession();
    allowed = Boolean(courier && String(order.delivery_person_id ?? "") === courier.courier.id);
  }
  if (!allowed) {
    return NextResponse.json({ ok: false, message: "برای دیدن عکس تحویل دسترسی ندارید." }, { status: 401 });
  }

  try {
    const bytes = await readStoredFile("payment-receipts", String(order.delivery_proof_path));
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(bytes.byteLength),
        "Cache-Control": "private, no-store"
      }
    });
  } catch {
    return NextResponse.json({ ok: false, message: "فایل عکس تحویل روی سرور پیدا نشد." }, { status: 404 });
  }
}
