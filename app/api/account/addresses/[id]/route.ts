import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCustomerSession } from "@/lib/auth/session";
import { zodFirstError, addressSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

async function ownedAddress(supabase: NonNullable<ReturnType<typeof getSupabaseAdmin>>, id: string, customerId: string) {
  const { data } = await supabase
    .from("customer_addresses")
    .select("id")
    .eq("id", id)
    .eq("customer_id", customerId)
    .maybeSingle();
  return data;
}

/** ویرایش آدرس */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const owned = await ownedAddress(supabase, params.id, session.customer.id);
  if (!owned) return NextResponse.json({ ok: false, message: "آدرس پیدا نشد." }, { status: 404 });

  const body = await request.json().catch(() => null);
  const parsed = addressSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  if (parsed.data.is_default) {
    await supabase
      .from("customer_addresses")
      .update({ is_default: false })
      .eq("customer_id", session.customer.id);
  }
  const values = parsed.data;
  const { error } = await supabase
    .from("customer_addresses")
    .update({
      title: values.title || null,
      full_address: values.full_address,
      city: values.city || "کاشمر",
      recipient_name: values.recipient_name || null,
      recipient_phone: values.recipient_phone || null,
      is_default: Boolean(values.is_default)
    })
    .eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ آدرس ناموفق بود." }, { status: 500 });
  return NextResponse.json({ ok: true, message: "آدرس به‌روز شد." });
}

/** حذف آدرس */
export async function DELETE(request: Request, { params }: { params: { id: string } }) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const owned = await ownedAddress(supabase, params.id, session.customer.id);
  if (!owned) return NextResponse.json({ ok: false, message: "آدرس پیدا نشد." }, { status: 404 });

  const { error } = await supabase.from("customer_addresses").delete().eq("id", params.id);
  if (error) return NextResponse.json({ ok: false, message: "حذف آدرس ناموفق بود." }, { status: 500 });
  return NextResponse.json({ ok: true, message: "آدرس حذف شد." });
}
