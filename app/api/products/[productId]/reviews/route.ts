import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  orderNumber: z.string().trim().min(6).max(20),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().max(255).optional().or(z.literal("")),
  content: z.string().trim().min(10).max(1500)
});

export async function POST(request: Request, { params }: { params: { productId: string } }) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "برای ثبت نظر ابتدا وارد حساب مشتری شوید." }, { status: 401 });
  const limit = checkRateLimit(request, "product-review", 5, 60 * 60_000, session.customer.id);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد ثبت نظر زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, message: "شمارهٔ سفارش، امتیاز یا متن نظر معتبر نیست." }, { status: 400 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: order } = await supabase
    .from("orders")
    .select("id")
    .eq("order_number", parsed.data.orderNumber)
    .eq("customer_id", session.customer.id)
    .eq("status", "delivered")
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش تحویل‌شده‌ای با این شماره در حساب شما پیدا نشد." }, { status: 403 });

  const { data: item } = await supabase
    .from("order_items")
    .select("id")
    .eq("order_id", order.id)
    .eq("product_id", params.productId)
    .maybeSingle();
  if (!item) return NextResponse.json({ ok: false, message: "این محصول در سفارش تحویل‌شدهٔ شما نبود." }, { status: 403 });

  const { error } = await supabase.from("product_reviews").insert({
    product_id: params.productId,
    customer_id: session.customer.id,
    order_id: order.id,
    rating: parsed.data.rating,
    title: parsed.data.title || null,
    content: parsed.data.content,
    status: "pending",
    is_verified_purchase: true
  });
  if (error?.code === "23505") return NextResponse.json({ ok: false, message: "برای این محصول و سفارش قبلاً نظری ثبت کرده‌اید." }, { status: 409 });
  if (error) return NextResponse.json({ ok: false, message: "ثبت نظر انجام نشد؛ دوباره تلاش کنید." }, { status: 500 });
  return NextResponse.json({ ok: true, message: "نظر ثبت شد و پس از بررسی نمایش داده می‌شود." }, { status: 201 });
}
