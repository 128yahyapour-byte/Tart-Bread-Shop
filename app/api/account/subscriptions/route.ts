import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { DELIVERY_METHODS, DELIVERY_SLOTS } from "@/lib/delivery-slots";
import { SUBSCRIPTION_WEEKDAYS } from "@/lib/subscriptions";
import { SUBSCRIPTION_CADENCES } from "@/lib/subscription-cadence";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  cadence: z.enum(SUBSCRIPTION_CADENCES).default("weekly"),
  weekday: z.number().int().min(0).max(SUBSCRIPTION_WEEKDAYS.length - 1).optional(),
  dayOfMonth: z.number().int().min(1).max(31).optional(),
  slot: z.enum(DELIVERY_SLOTS),
  method: z.enum(DELIVERY_METHODS),
  zoneId: z.string().uuid().optional().or(z.literal("")),
  address: z.string().trim().max(2000).optional().or(z.literal("")),
  items: z.array(z.object({ productId: z.string().uuid(), qty: z.number().int().min(1).max(99) })).min(1, "حداقل یک نان انتخاب کنید.").max(50)
});

/** ساخت اشتراک نان (هفتگی یا ماهانه) برای مشتری واردشده */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "subscription-save", 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد ذخیرهٔ اشتراک از این اتصال زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "private, no-store" } }
    );
  }

  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "برای ساخت اشتراک نان ابتدا وارد حساب خود شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error, "دوره، روز، بازه یا سبد اشتراک معتبر نیست.") }, { status: 400 });
  }
  const input = parsed.data;
  if (input.cadence === "weekly" && typeof input.weekday !== "number") {
    return NextResponse.json({ ok: false, message: "روز هفتهٔ اشتراک را انتخاب کنید." }, { status: 400 });
  }
  if (input.cadence === "monthly" && typeof input.dayOfMonth !== "number") {
    return NextResponse.json({ ok: false, message: "روز ماه اشتراک را انتخاب کنید." }, { status: 400 });
  }
  const weekly = input.cadence === "weekly";
  const weekday = weekly ? Number(input.weekday) : null;
  const dayOfMonth = weekly ? null : Number(input.dayOfMonth);

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    const qty = (quantities.get(item.productId) ?? 0) + item.qty;
    if (qty > 99) return NextResponse.json({ ok: false, message: "تعداد محصول از حد مجاز بیشتر است." }, { status: 400 });
    quantities.set(item.productId, qty);
  }

  let zoneId: string | null = null;
  if (input.method === "courier") {
    if (!input.zoneId) return NextResponse.json({ ok: false, message: "برای ارسال با پیک، محدودهٔ ارسال را انتخاب کنید." }, { status: 400 });
    if ((input.address ?? "").trim().length < 10) {
      return NextResponse.json({ ok: false, message: "نشانی کامل تحویل را وارد کنید." }, { status: 400 });
    }
    const { data: zone, error: zoneError } = await supabase
      .from("delivery_zones")
      .select("id")
      .eq("id", input.zoneId)
      .eq("is_active", true)
      .maybeSingle();
    if (zoneError) return NextResponse.json({ ok: false, message: "بررسی محدودهٔ ارسال انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
    if (!zone) return NextResponse.json({ ok: false, message: "این محدودهٔ ارسال دیگر فعال نیست؛ محدودهٔ دیگری انتخاب کنید." }, { status: 409 });
    zoneId = zone.id;
  }

  const { data: existing, error: existingError } = await supabase
    .from("bread_subscriptions")
    .select("id")
    .eq("customer_id", session.customer.id)
    .neq("status", "cancelled")
    .maybeSingle();
  if (existingError) return NextResponse.json({ ok: false, message: "بررسی اشتراک فعلی انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  if (existing) {
    return NextResponse.json({ ok: false, message: "شما یک اشتراک فعال دارید؛ برای ساخت اشتراک تازه، اول اشتراک فعلی را لغو کنید." }, { status: 409 });
  }

  const { data: products, error: productError } = await supabase
    .from("products")
    .select("id, name, is_active, price, min_order_qty, max_order_qty")
    .in("id", [...quantities.keys()]);
  if (productError) return NextResponse.json({ ok: false, message: "بررسی نان‌های انتخابی انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  const byId = new Map<string, any>((products ?? []).map((product: any) => [product.id, product]));
  for (const [productId, qty] of quantities) {
    const product = byId.get(productId);
    if (!product || !product.is_active) {
      return NextResponse.json({ ok: false, message: "یکی از نان‌های انتخابی دیگر در فروشگاه فعال نیست." }, { status: 409 });
    }
    if (Number(product.price) <= 0) {
      return NextResponse.json({ ok: false, message: "یکی از نان‌های انتخابی قیمت ثبت‌شده ندارد؛ آن را از سبد بردارید." }, { status: 409 });
    }
    const min = Number(product.min_order_qty ?? 1);
    const max = Number(product.max_order_qty ?? 99);
    if (qty < min || qty > max) {
      return NextResponse.json({ ok: false, message: `تعداد «${product.name}» باید بین ${min.toLocaleString("fa-IR")} و ${max.toLocaleString("fa-IR")} باشد.` }, { status: 409 });
    }
  }

  const { data: subscription, error: insertError } = await supabase
    .from("bread_subscriptions")
    .insert({
      customer_id: session.customer.id,
      status: "active",
      cadence: input.cadence,
      weekday,
      day_of_month: dayOfMonth,
      delivery_method: input.method,
      delivery_time_slot: input.slot,
      delivery_address: input.method === "courier" ? (input.address ?? "").trim() : null,
      delivery_zone_id: zoneId
    })
    .select("id")
    .maybeSingle();
  if (insertError || !subscription) {
    const duplicate = String(insertError?.message ?? "").includes("idx_bread_subscriptions_one_open") || insertError?.code === "23505";
    return NextResponse.json(
      { ok: false, message: duplicate ? "شما یک اشتراک فعال دارید؛ برای ساخت اشتراک تازه، اول اشتراک فعلی را لغو کنید." : "ذخیرهٔ اشتراک انجام نشد؛ دوباره تلاش کنید." },
      { status: duplicate ? 409 : 503 }
    );
  }

  const { error: itemsError } = await supabase.from("bread_subscription_items").insert(
    [...quantities].map(([productId, qty]) => ({ subscription_id: subscription.id, product_id: productId, qty }))
  );
  if (itemsError) {
    await supabase.from("bread_subscriptions").delete().eq("id", subscription.id);
    return NextResponse.json({ ok: false, message: "ذخیرهٔ نان‌های اشتراک انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }

  return NextResponse.json(
    {
      ok: true,
      subscriptionId: subscription.id,
      message: weekly
        ? "اشتراک هفتگی نان فعال شد؛ در روز انتخابی، پیش‌نویس سفارش ساخته و برایتان پیامک می‌شود."
        : "اشتراک ماهانه نان فعال شد؛ در روز انتخابی هر ماه، پیش‌نویس سفارش ساخته و برایتان پیامک می‌شود."
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
