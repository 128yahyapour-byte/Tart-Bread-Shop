import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCustomerSession } from "@/lib/auth/session";
import { zodFirstError, addressSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** فهرست آدرس‌های ذخیره‌شدهٔ مشتری */
export async function GET() {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data, error } = await supabase
    .from("customer_addresses")
    .select("*")
    .eq("customer_id", session.customer.id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ ok: false, message: "خواندن آدرس‌ها ناموفق بود." }, { status: 500 });
  return NextResponse.json({ ok: true, addresses: data ?? [] });
}

/** افزودن آدرس جدید */
export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = addressSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }

  const values = parsed.data;
  if (values.is_default) {
    await supabase
      .from("customer_addresses")
      .update({ is_default: false })
      .eq("customer_id", session.customer.id);
  }

  const { data, error } = await supabase
    .from("customer_addresses")
    .insert({
      customer_id: session.customer.id,
      title: values.title || null,
      full_address: values.full_address,
      city: values.city || "کاشمر",
      recipient_name: values.recipient_name || null,
      recipient_phone: values.recipient_phone || null,
      is_default: Boolean(values.is_default)
    })
    .select()
    .single();
  if (error) return NextResponse.json({ ok: false, message: "افزودن آدرس ناموفق بود." }, { status: 500 });
  return NextResponse.json({ ok: true, address: data, message: "آدرس ذخیره شد." });
}
