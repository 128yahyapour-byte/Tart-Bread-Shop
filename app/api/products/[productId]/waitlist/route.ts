import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { tehranToday } from "@/lib/admin/tehran";
import { productIsUnavailableToday } from "@/lib/waitlist";

export const dynamic = "force-dynamic";

/** ثبت درخواست «خبرم کن» برای محصولی که امروز موجود یا پخت‌شده نیست */
export async function POST(_request: Request, { params }: { params: { productId: string } }) {
  const limit = checkRateLimit(_request, "product-waitlist", 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, message: "برای «خبرم کن» اول وارد حساب خود شوید." },
      { status: 401 }
    );
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const productId = String(params.productId ?? "");
  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id, name, slug, is_active, is_available_today, daily_stock, daily_stock_used, daily_stock_date")
    .eq("id", productId)
    .maybeSingle();
  if (productError) {
    return NextResponse.json({ ok: false, message: "بررسی محصول ناموفق بود؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!product || !product.is_active) {
    return NextResponse.json({ ok: false, message: "این نان در فروشگاه فعال نیست." }, { status: 404 });
  }

  const today = tehranToday();
  if (!productIsUnavailableToday(product, today)) {
    return NextResponse.json(
      { ok: false, message: "این نان همین حالا موجود است؛ می‌توانید سفارش دهید." },
      { status: 409 }
    );
  }

  const { error } = await supabase
    .from("product_wait_requests")
    .upsert(
      {
        customer_id: session.customer.id,
        product_id: product.id,
        wait_date: today
      },
      { onConflict: "customer_id,product_id,wait_date" }
    );
  if (error) {
    return NextResponse.json(
      { ok: false, message: "ثبت «خبرم کن» انجام نشد؛ دوباره تلاش کنید." },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      waiting: true,
      message: "به شما خبر می‌دهیم؛ وقتی نان موجود شد به شما اطلاع می‌دهیم."
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
