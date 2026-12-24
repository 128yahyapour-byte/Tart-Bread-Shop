import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { tehranToday } from "@/lib/admin/tehran";
import { faNumber } from "@/lib/money";
import { loadBakerySettings, type Bakery } from "@/lib/bakeries";
import {
  b2bAvailableStock,
  b2bItemKey,
  getB2BBuyer,
  loadB2BReservedQuantities
} from "@/lib/b2b";
import { wholesaleMinOrderFor, wholesaleTierForQuantity, wholesaleUnitPrice } from "@/lib/wholesale-pricing";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  deliveryMethod: z.enum(["pickup", "courier"], {
    errorMap: () => ({ message: "روش تحویل (دریافت حضوری یا ارسال با پیک) را انتخاب کنید." })
  }),
  windowId: z
    .string({ required_error: "بازهٔ ارسال عمده را انتخاب کنید.", invalid_type_error: "بازهٔ ارسال عمده را انتخاب کنید." })
    .trim()
    .min(2, "بازهٔ ارسال عمده را انتخاب کنید."),
  zoneId: z.string().trim().optional().default(""),
  items: z
    .array(
      z.object({
        bakery: z.string().trim().min(2, "نانوایی انتخاب‌شده معتبر نیست."),
        product: z.string().trim().min(2, "محصول انتخاب‌شده معتبر نیست."),
        quantity: z
          .number({
            invalid_type_error: "تعداد محصول باید عدد صحیح باشد.",
            required_error: "تعداد محصول را وارد کنید."
          })
          .int("تعداد محصول باید عدد صحیح باشد.")
          .min(1, "تعداد محصول باید دست‌کم ۱ باشد.")
          .max(100_000, "تعداد محصول بیش از حد مجاز است.")
      }),
      { invalid_type_error: "اقلام سفارش عمده را درست وارد کنید." }
    )
    .min(1, "دست‌کم یک محصول با حداقل تعداد عمده انتخاب کنید.")
    .max(100, "تعداد اقلام سفارش عمده بیش از حد مجاز است.")
});

type B2BOrderError = { message: string; status: number };

function orderErrorMessage(raw: string): B2BOrderError {
  const value = String(raw ?? "");
  const afterLastColon = (prefix: string) => {
    const index = value.lastIndexOf(prefix);
    return index >= 0 ? value.slice(index + prefix.length).trim() : "";
  };
  if (value.includes("b2b:empty_cart")) return { message: "سبد عمده‌فروشی خالی است.", status: 400 };
  if (value.includes("b2b:invalid_delivery")) return { message: "روش تحویل معتبر نیست؛ دوباره انتخاب کنید.", status: 400 };
  if (value.includes("b2b:address_required")) {
    return { message: "نشانی کسب‌وکار برای ارسال با پیک کامل نیست؛ نشانی ثبت‌شده را کامل کنید.", status: 400 };
  }
  if (value.includes("b2b:invalid_date")) return { message: "روز تحویل معتبر نیست؛ صفحه را تازه کنید.", status: 400 };
  if (value.includes("b2b:window_required")) return { message: "بازهٔ ارسال عمده را انتخاب کنید.", status: 400 };
  if (value.includes("b2b:window_unavailable")) {
    return { message: "بازهٔ ارسال عمدهٔ انتخاب‌شده فعال نیست؛ بازهٔ دیگری انتخاب کنید.", status: 409 };
  }
  if (value.includes("b2b:zone_required")) return { message: "محدودهٔ ارسال داخل کاشمر را انتخاب کنید.", status: 400 };
  if (value.includes("b2b:window_capacity_exceeded")) {
    return { message: "ظرفیت این بازهٔ ارسال عمده پر شده است؛ تعداد کمتری یا بازهٔ دیگری انتخاب کنید.", status: 409 };
  }
  if (value.includes("b2b:buyer_not_found") || value.includes("b2b:buyer_not_approved")) {
    return { message: "حساب خریدار عمدهٔ شما هنوز تأیید نشده است؛ کمی بعد دوباره تلاش کنید.", status: 403 };
  }
  if (value.includes("b2b:buyer_mismatch")) return { message: "حساب خریدار عمده با این نشست هم‌خوانی ندارد؛ دوباره وارد شوید.", status: 403 };
  if (value.includes("b2b:duplicate_items")) return { message: "سبد عمده‌فروشی نامعتبر است؛ صفحه را تازه کنید.", status: 400 };
  if (value.includes("b2b:invalid_item")) return { message: "یکی از اقلام سبد عمده‌فروشی معتبر نیست؛ صفحه را تازه کنید.", status: 400 };
  if (value.includes("b2b:quantity_limit")) return { message: "تعداد یکی از محصولات بیش از حد مجاز است.", status: 400 };
  if (value.includes("b2b:min_order")) {
    return { message: "حداقل سفارش عمدهٔ یکی از نانوایی‌ها رعایت نشده است؛ تعداد بیشتری انتخاب کنید.", status: 409 };
  }
  if (value.includes("b2b:price_unavailable")) {
    const name = afterLastColon("b2b:price_unavailable:");
    return { message: `قیمت عمدهٔ «${name || "یکی از محصولات"}» ثبت نشده است؛ آن را از سبد بردارید.`, status: 409 };
  }
  if (value.includes("b2b:stock_unavailable")) {
    const name = afterLastColon("b2b:stock_unavailable:");
    return { message: `«${name || "یکی از محصولات"}» امروز در این نانوایی موجود نیست.`, status: 409 };
  }
  if (value.includes("b2b:stock_exceeded")) {
    const name = afterLastColon("b2b:stock_exceeded:");
    return {
      message: `موجودی «${name || "یکی از محصولات"}» برای این تعداد کافی نیست؛ مقدار کمتری انتخاب کنید.`,
      status: 409
    };
  }
  if (value.includes("b2b:capacity_exceeded")) {
    const name = afterLastColon("b2b:capacity_exceeded:");
    return {
      message: `ظرفیت عمده‌فروشی «${name || "یکی از محصولات"}» برای این تعداد کافی نیست؛ مقدار کمتری انتخاب کنید.`,
      status: 409
    };
  }
  if (value.includes("b2b_window:capacity_exceeded:")) {
    const remaining = afterLastColon("b2b_window:capacity_exceeded:");
    return {
      message: `ظرفیت بازهٔ ارسال عمده برای امروز کافی نیست؛ حداکثر ${faNumber(Number(remaining) || 0)} عدد باقی مانده است.`,
      status: 409
    };
  }
  if (value.includes("b2b_window:window_required")) {
    return { message: "بازهٔ ارسال عمده را انتخاب کنید.", status: 400 };
  }
  if (value.includes("b2b_window:window_invalid")) {
    return { message: "بازهٔ ارسال عمده معتبر نیست؛ صفحه را تازه کنید.", status: 400 };
  }
  if (value.includes("b2b_window:capacity_invalid")) {
    return { message: "ظرفیت بازهٔ ارسال عمده معتبر نیست؛ صفحه را تازه کنید.", status: 400 };
  }
  if (value.includes("b2b_window:zone_required")) {
    return { message: "محدودهٔ ارسال داخل کاشمر را انتخاب کنید.", status: 400 };
  }
  if (value.includes("b2b_window:invalid_order")) {
    return { message: "اطلاعات سفارش عمده معتبر نیست؛ دوباره تلاش کنید.", status: 400 };
  }
  if (value.includes("b2b:tracking_conflict")) return { message: "ثبت سفارش عمده انجام نشد؛ دوباره تلاش کنید.", status: 500 };
  return { message: "ثبت سفارش عمده انجام نشد؛ دوباره تلاش کنید.", status: 500 };
}

/** ثبت سفارش از سبد عمده‌فروشی با بررسی اتمیک موجودی، ظرفیت و حداقل تعداد */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "b2b-order", 20, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد ثبت سفارش‌های عمده زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), "Cache-Control": "no-store" } }
    );
  }

  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json(
      { ok: false, message: "برای ثبت سفارش عمده ابتدا وارد حساب خود شوید." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "پایگاه‌داده متصل نیست؛ کمی بعد دوباره تلاش کنید." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: zodFirstError(parsed.error, "سبد عمده‌فروشی معتبر نیست.") },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  const input = parsed.data;

  const buyer = await getB2BBuyer(supabase, session.customer.id);
  if (!buyer || buyer.status !== "approved") {
    return NextResponse.json(
      { ok: false, message: "حساب خریدار عمدهٔ شما هنوز تأیید نشده است؛ کمی بعد دوباره تلاش کنید." },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const quantities = new Map<string, { bakery: string; product: string; quantity: number }>();
  for (const item of input.items) {
    const key = b2bItemKey(item.bakery, item.product);
    const current = quantities.get(key);
    if (current) current.quantity += item.quantity;
    else quantities.set(key, { bakery: item.bakery, product: item.product, quantity: item.quantity });
    if ((current?.quantity ?? item.quantity) > 100_000) {
      return NextResponse.json(
        { ok: false, message: "تعداد یکی از محصولات بیش از حد مجاز است." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  let settings;
  let bakeries: Bakery[] = [];
  let reserved = new Map<string, number>();
  const today = tehranToday();
  try {
    settings = await loadBakerySettings();
    bakeries = settings.bakeries;
    reserved = await loadB2BReservedQuantities(supabase, today);
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "بررسی موجودی نانوایی‌ها انجام نشد؛ دوباره تلاش کنید."
      },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  const window = settings.deliveryWindows.find((entry) => entry.id === input.windowId) ?? null;
  if (!window) {
    return NextResponse.json(
      { ok: false, message: "بازهٔ ارسال عمده پیدا نشد؛ صفحه را تازه کنید و بازه را دوباره انتخاب کنید." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }
  const zoneId = input.zoneId.trim();
  if (input.deliveryMethod === "courier" && !zoneId) {
    return NextResponse.json(
      { ok: false, message: "محدودهٔ ارسال داخل کاشمر را انتخاب کنید." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (zoneId && !window.zoneIds.includes(zoneId)) {
    return NextResponse.json(
      { ok: false, message: "محدودهٔ انتخاب‌شده در این بازهٔ ارسال عمده پوشش داده نمی‌شود؛ محدوده یا بازه را عوض کنید." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }
  const zone = zoneId ? settings.deliveryZones.find((entry) => entry.id === zoneId) ?? null : null;
  if (input.deliveryMethod === "courier" && !zone) {
    return NextResponse.json(
      { ok: false, message: "محدودهٔ انتخاب‌شده پیدا نشد؛ صفحه را تازه کنید و دوباره تلاش کنید." },
      { status: 409, headers: { "Cache-Control": "no-store" } }
    );
  }

  const itemsPayload: {
    bakery_slug: string;
    bakery_name: string;
    bread: string;
    product_name: string;
    quantity: number;
    wholesale_price: number;
    bakery_min_order: number;
    stock: number;
    wholesale_capacity: number;
    tier_min_qty: number;
  }[] = [];

  for (const selected of quantities.values()) {
    const bakery = bakeries.find((entry) => entry.slug === selected.bakery);
    if (!bakery) {
      return NextResponse.json(
        { ok: false, message: "نانوایی انتخاب‌شده پیدا نشد؛ صفحه را تازه کنید و دوباره تلاش کنید." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const product = bakery.products.find((entry) => entry.name === selected.product);
    if (!product) {
      return NextResponse.json(
        { ok: false, message: `محصول «${selected.product}» در «${bakery.name}» پیدا نشد؛ صفحه را تازه کنید.` },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    const key = b2bItemKey(bakery.slug, product.name);
    const available = b2bAvailableStock(product, reserved.get(key) ?? 0);
    if (available <= 0) {
      return NextResponse.json(
        { ok: false, message: `«${product.name}» امروز در «${bakery.name}» موجود نیست.` },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (available < 1) {
      return NextResponse.json(
        { ok: false, message: `موجودی «${product.name}» امروز در «${bakery.name}» تمام شده است.` },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (selected.quantity > available) {
      return NextResponse.json(
        {
          ok: false,
          message: `فقط ${faNumber(available)} عدد از «${product.name}» برای سفارش عمده باقی مانده است.`
        },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }
    const unitPrice = wholesaleUnitPrice(product, selected.quantity);
    if (unitPrice <= 0) {
      return NextResponse.json(
        { ok: false, message: `قیمت عمدهٔ «${product.name}» ثبت نشده است؛ آن را از سبد بردارید.` },
        { status: 409, headers: { "Cache-Control": "no-store" } }
      );
    }
    itemsPayload.push({
      bakery_slug: bakery.slug,
      bakery_name: bakery.name,
      bread: product.bread,
      product_name: product.name,
      quantity: selected.quantity,
      wholesale_price: unitPrice,
      bakery_min_order: wholesaleMinOrderFor(bakery),
      stock: product.stock,
      wholesale_capacity: product.wholesaleCapacity,
      tier_min_qty: wholesaleTierForQuantity(product, selected.quantity).minQty
    });
  }

  const bakeryTotals = new Map<string, { name: string; quantity: number; minOrder: number }>();
  for (const item of itemsPayload) {
    const current = bakeryTotals.get(item.bakery_slug);
    if (current) current.quantity += item.quantity;
    else {
      bakeryTotals.set(item.bakery_slug, {
        name: item.bakery_name,
        quantity: item.quantity,
        minOrder: item.bakery_min_order
      });
    }
  }
  for (const entry of bakeryTotals.values()) {
    if (entry.quantity < entry.minOrder) {
      return NextResponse.json(
        {
          ok: false,
          message: `حداقل سفارش عمدهٔ «${entry.name}» ${faNumber(entry.minOrder)} عدد است؛ ${faNumber(entry.minOrder - entry.quantity)} عدد دیگر انتخاب کنید.`
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
  }

  const deliveryAddress = input.deliveryMethod === "courier" ? buyer.address.trim() : "";
  if (input.deliveryMethod === "courier" && deliveryAddress.length < 10) {
    return NextResponse.json(
      { ok: false, message: "نشانی کسب‌وکار برای ارسال با پیک کامل نیست؛ نشانی ثبت‌شده را کامل کنید." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { data, error } = await supabase.rpc("confirm_b2b_order_with_window", {
    p_order: {
      buyer_id: buyer.id,
      customer_id: session.customer.id,
      delivery_method: input.deliveryMethod,
      delivery_address: deliveryAddress,
      delivery_date: today,
      notes: "",
      delivery_window_id: window.id,
      delivery_window_label: window.label,
      delivery_window_start: window.start,
      delivery_window_end: window.end,
      delivery_zone_id: zone?.id ?? null,
      delivery_zone_name: zone?.name ?? null,
      window_capacity: window.capacity
    },
    p_items: itemsPayload
  });

  if (error || !data?.ok || !data.trackingCode) {
    const mapped = orderErrorMessage(error?.message ?? "");
    return NextResponse.json(
      { ok: false, message: mapped.message },
      { status: mapped.status, headers: { "Cache-Control": "private, no-store" } }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      message: "سفارش عمده ثبت شد؛ کد پیگیری را نگه دارید.",
      order: {
        id: data.orderId,
        trackingCode: data.trackingCode,
        status: data.status ?? "new",
        deliveryMethod: data.deliveryMethod ?? input.deliveryMethod,
        deliveryDate: data.deliveryDate ?? today,
        total: Number(data.total ?? 0),
        subtotal: Number(data.subtotal ?? 0),
        deliveryWindowId: data.deliveryWindowId ?? window.id,
        deliveryWindowLabel: data.deliveryWindowLabel ?? window.label,
        deliveryWindowStart: data.deliveryWindowStart ?? window.start,
        deliveryWindowEnd: data.deliveryWindowEnd ?? window.end,
        deliveryZoneName: data.deliveryZoneName ?? zone?.name ?? null,
        totalQuantity: Number(data.totalQuantity ?? 0),
        capacityReserved: Number(data.capacityReserved ?? 0),
        remainingCapacity: Number(data.remainingCapacity ?? 0),
        createdAt: data.createdAt ?? new Date().toISOString()
      }
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
