import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ productId: z.string().uuid() }).strict();

async function getRequestContext() {
  const session = await getCustomerSession();
  if (!session) return { response: NextResponse.json({ ok: false, message: "برای ذخیرهٔ نان محبوب ابتدا وارد شوید." }, { status: 401 }) };
  const supabase = getSupabaseAdmin();
  if (!supabase) return { response: NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 }) };
  return { session, supabase };
}

export async function POST(request: Request) {
  const context = await getRequestContext();
  if ("response" in context) return context.response;

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "محصول معتبر نیست." }, { status: 400 });

  const { data: product, error: productError } = await context.supabase
    .from("products")
    .select("id")
    .eq("id", parsed.data.productId)
    .eq("is_active", true)
    .maybeSingle();
  if (productError) return NextResponse.json({ ok: false, message: "بررسی محصول ناموفق بود؛ دوباره تلاش کنید." }, { status: 503 });
  if (!product) return NextResponse.json({ ok: false, message: "این محصول دیگر در فروشگاه فعال نیست." }, { status: 404 });

  const { error } = await context.supabase
    .from("favorites")
    .upsert({ customer_id: context.session.customer.id, product_id: product.id }, { onConflict: "customer_id,product_id" });
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ نان محبوب انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  return NextResponse.json({ ok: true, saved: true });
}

export async function DELETE(request: Request) {
  const context = await getRequestContext();
  if ("response" in context) return context.response;

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "محصول معتبر نیست." }, { status: 400 });

  const { error } = await context.supabase
    .from("favorites")
    .delete()
    .eq("customer_id", context.session.customer.id)
    .eq("product_id", parsed.data.productId);
  if (error) return NextResponse.json({ ok: false, message: "حذف از نان‌های محبوب انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  return NextResponse.json({ ok: true, saved: false });
}
