import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { loadBakery } from "@/lib/bakeries";
import { b2bWeeklyDraftMessage } from "@/lib/b2b-weekly";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };
const bodySchema = z.object({ action: z.enum(["confirm", "reject"]) });

/** تأیید یا رد پیش‌نویس یک روز از سفارش هفتگی عمده؛ بررسی موجودی و ظرفیت روی سرور */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const limit = checkRateLimit(request, "b2b-weekly-draft", 60, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد تأیید یا رد پیش‌نویس‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), ...noStore } }
    );
  }

  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "برای تأیید یا رد پیش‌نویس ابتدا وارد حساب خود شوید." }, { status: 401, headers: noStore });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "درخواست معتبر نیست." }, { status: 400, headers: noStore });

  const idParsed = z.string().uuid().safeParse(params.id);
  if (!idParsed.success) return NextResponse.json({ ok: false, message: "پیش‌نویس پیدا نشد." }, { status: 404, headers: noStore });

  const { data: draft, error: draftError } = await supabase
    .from("b2b_weekly_order_drafts")
    .select("id, weekly_order_id")
    .eq("id", idParsed.data)
    .maybeSingle();
  if (draftError) return NextResponse.json({ ok: false, message: "خواندن پیش‌نویس انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
  if (!draft) return NextResponse.json({ ok: false, message: "پیش‌نویس پیدا نشد." }, { status: 404, headers: noStore });

  const { data: order, error: orderError } = await supabase
    .from("b2b_weekly_orders")
    .select("id, customer_id, bakery_slug, bakery_name")
    .eq("id", draft.weekly_order_id)
    .maybeSingle();
  if (orderError) return NextResponse.json({ ok: false, message: "خواندن سفارش هفتگی انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
  if (!order || order.customer_id !== session.customer.id) {
    return NextResponse.json({ ok: false, message: "پیش‌نویس پیدا نشد." }, { status: 404, headers: noStore });
  }

  let products: { name: string; bread: string; stock: number; wholesaleCapacity: number; wholesalePrice: number }[] = [];
  if (parsed.data.action === "confirm") {
    let bakery;
    try {
      bakery = await loadBakery(order.bakery_slug);
    } catch (error) {
      return NextResponse.json(
        { ok: false, message: error instanceof Error ? error.message : "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ دوباره تلاش کنید." },
        { status: 503, headers: noStore }
      );
    }
    if (!bakery) {
      return NextResponse.json(
        { ok: false, message: `نانوایی «${order.bakery_name}» دیگر در فهرست کاشمر نیست؛ با پشتیبانی تماس بگیرید.` },
        { status: 409, headers: noStore }
      );
    }
    products = bakery.products.map((product) => ({
      name: product.name,
      bread: product.bread,
      stock: Number(product.stock) || 0,
      wholesaleCapacity: Number(product.wholesaleCapacity) || 0,
      wholesalePrice: Number(product.wholesalePrice) || 0
    }));
  }

  const { data, error } = await supabase.rpc("resolve_b2b_weekly_draft", {
    p_draft_id: draft.id,
    p_customer_id: session.customer.id,
    p_action: parsed.data.action,
    p_products: products
  });
  if (error) {
    return NextResponse.json({ ok: false, message: "بررسی پیش‌نویس انجام نشد؛ دوباره تلاش کنید." }, { status: 503, headers: noStore });
  }
  if (!data?.ok) {
    const notFound = data?.code === "b2b_weekly:not_found";
    return NextResponse.json(
      { ok: false, message: b2bWeeklyDraftMessage(data ?? {}) },
      { status: notFound ? 404 : 409, headers: noStore }
    );
  }

  return NextResponse.json(
    { ok: true, message: b2bWeeklyDraftMessage(data ?? {}) },
    { headers: noStore }
  );
}
