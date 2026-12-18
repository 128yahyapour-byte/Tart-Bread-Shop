import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { DELIVERY_METHODS, DELIVERY_SLOTS } from "@/lib/delivery-slots";
import { SUBSCRIPTION_WEEKDAYS } from "@/lib/subscriptions";
import { loadBakeries } from "@/lib/bakeries";
import { tehranToday } from "@/lib/admin/tehran";
import { zodFirstError } from "@/lib/validation";
import {
  b2bWeeklyDraftMessage,
  loadApprovedB2BBuyer,
  runDailyB2BWeeklyOrderDrafts
} from "@/lib/b2b-weekly";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

const bodySchema = z.object({
  bakerySlug: z.string().trim().min(2, "نانوایی را انتخاب کنید.").max(64, "نامک نانوایی معتبر نیست."),
  weekdays: z
    .array(z.number().int().min(0).max(SUBSCRIPTION_WEEKDAYS.length - 1))
    .min(1, "دست‌کم یک روز هفته را انتخاب کنید.")
    .max(SUBSCRIPTION_WEEKDAYS.length, "تعداد روزهای هفته بیش از حد مجاز است."),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1, "محصول انتخاب‌شده معتبر نیست.").max(100, "نام محصول طولانی است."),
        qty: z
          .number({ invalid_type_error: "تعداد محصول باید عدد صحیح باشد.", required_error: "تعداد محصول را وارد کنید." })
          .int("تعداد محصول باید عدد صحیح باشد.")
          .min(1, "تعداد محصول باید دست‌کم ۱ باشد.")
          .max(100000, "تعداد محصول بیش از حد مجاز است.")
      })
    )
    .min(1, "دست‌کم یک نان و تعداد آن را انتخاب کنید.")
    .max(50, "تعداد محصولات انتخابی بیش از حد مجاز است."),
  deliveryMethod: z.enum(DELIVERY_METHODS, {
    errorMap: () => ({ message: "روش تحویل (حضوری یا پیک) را انتخاب کنید." })
  }),
  deliverySlot: z.enum(DELIVERY_SLOTS, {
    errorMap: () => ({ message: "بازهٔ تحویل را انتخاب کنید." })
  }),
  deliveryAddress: z.string().trim().max(2000, "نشانی تحویل طولانی است.").optional().or(z.literal(""))
});

/** ساخت سفارش هفتگی ثابت برای خریدار تأییدشدهٔ عمده */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "b2b-weekly-save", 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد ذخیرهٔ سفارش هفتگی زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), ...noStore } }
    );
  }

  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "برای ساخت سفارش هفتگی عمده ابتدا وارد حساب خود شوید." }, { status: 401, headers: noStore });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400, headers: noStore });
  }
  const input = parsed.data;

  const weekdays = [...new Set(input.weekdays)].sort((a, b) => a - b);
  if (weekdays.length !== input.weekdays.length) {
    return NextResponse.json({ ok: false, message: "روز هفتهٔ تکراری انتخاب شده است." }, { status: 400, headers: noStore });
  }
  if (input.deliveryMethod === "courier" && (input.deliveryAddress ?? "").trim().length < 10) {
    return NextResponse.json({ ok: false, message: "نشانی کامل تحویل را وارد کنید." }, { status: 400, headers: noStore });
  }

  let buyer;
  try {
    buyer = await loadApprovedB2BBuyer(supabase, {
      id: session.customer.id,
      phone: session.customer.phone,
      fullName: session.customer.full_name
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "بررسی تأیید خریدار عمده انجام نشد؛ دوباره تلاش کنید." },
      { status: 503, headers: noStore }
    );
  }
  if (!buyer) {
    return NextResponse.json(
      {
        ok: false,
        message: "فقط خریداران تأییدشدهٔ عمده می‌توانند سفارش هفتگی بسازند؛ ابتدا درخواست عمده‌فروشی ثبت کنید تا نانوایی آن را بپذیرد."
      },
      { status: 403, headers: noStore }
    );
  }

  let bakeries;
  try {
    bakeries = await loadBakeries();
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ دوباره تلاش کنید." },
      { status: 503, headers: noStore }
    );
  }
  const bakery = bakeries.find((item) => item.slug === input.bakerySlug);
  if (!bakery) {
    return NextResponse.json(
      { ok: false, message: "نانوایی انتخاب‌شده پیدا نشد؛ صفحه را تازه کنید و دوباره تلاش کنید." },
      { status: 404, headers: noStore }
    );
  }

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    const qty = (quantities.get(item.name) ?? 0) + item.qty;
    if (qty > 100000) {
      return NextResponse.json({ ok: false, message: "تعداد یکی از محصولات بیش از حد مجاز است." }, { status: 400, headers: noStore });
    }
    quantities.set(item.name, qty);
  }

  const items: { name: string; bread: string; qty: number; wholesalePrice: number }[] = [];
  for (const [name, qty] of quantities) {
    const product = bakery.products.find((entry) => entry.name === name);
    if (!product) {
      return NextResponse.json(
        { ok: false, message: `محصول «${name}» در این نانوایی پیدا نشد؛ صفحه را تازه کنید.` },
        { status: 400, headers: noStore }
      );
    }
    if (Number(product.wholesalePrice) <= 0) {
      return NextResponse.json(
        { ok: false, message: `قیمت عمدهٔ «${product.name}» ثبت نشده است؛ با نانوایی تماس بگیرید.` },
        { status: 409, headers: noStore }
      );
    }
    items.push({
      name: product.name,
      bread: product.bread,
      qty,
      wholesalePrice: Number(product.wholesalePrice)
    });
  }

  const today = tehranToday();
  const { data, error } = await supabase.rpc("create_b2b_weekly_order", {
    p_customer_id: session.customer.id,
    p_business_name: buyer.businessName,
    p_phone: buyer.phone,
    p_bakery_slug: bakery.slug,
    p_bakery_name: bakery.name,
    p_delivery_method: input.deliveryMethod,
    p_delivery_time_slot: input.deliverySlot,
    p_delivery_address: input.deliveryMethod === "courier" ? (input.deliveryAddress ?? "").trim() : "",
    p_weekdays: weekdays,
    p_items: items,
    p_today: today
  });
  if (error || !data?.ok) {
    return NextResponse.json(
      { ok: false, message: b2bWeeklyDraftMessage({ ...(data ?? {}), message: error?.message }) },
      { status: data?.code ? 409 : 503, headers: noStore }
    );
  }

  // یادآوری روزهای نزدیک (امروز/فردا) در همین درخواست هم بررسی می‌شود؛
  // زمان‌بند روزانه بقیهٔ روزها را پیگیری می‌کند.
  await runDailyB2BWeeklyOrderDrafts(today).catch(() => null);

  return NextResponse.json(
    {
      ok: true,
      weeklyOrderId: data.weeklyOrderId,
      draftsCreated: Number(data.draftsCreated ?? 0),
      message: "سفارش هفتگی عمده فعال شد؛ پیش‌نویس روزهای انتخابی ساخته شد و پیش از مهلت پیامک یادآوری می‌رسد."
    },
    { headers: noStore }
  );
}
