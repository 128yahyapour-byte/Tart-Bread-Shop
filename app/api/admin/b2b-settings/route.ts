import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import {
  loadBakerySettings,
  saveBakerySettings,
  type Bakery,
  type BakerySettingsData
} from "@/lib/bakeries";
import { wholesaleFaDigits } from "@/lib/wholesale-pricing";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const tierSchema = z.object({
  minQty: z
    .number({ invalid_type_error: "حداقل تعداد پلکان قیمت عمده باید عدد صحیح باشد." })
    .int("حداقل تعداد پلکان قیمت عمده باید عدد صحیح باشد.")
    .min(1, "حداقل تعداد پلکان قیمت عمده باید دست‌کم ۱ باشد.")
    .max(100_000, "حداقل تعداد پلکان قیمت عمده بیش از حد مجاز است."),
  price: z
    .number({ invalid_type_error: "قیمت پلکان عمده باید عدد صحیح باشد." })
    .int("قیمت پلکان عمده باید عدد صحیح باشد.")
    .min(1, "قیمت پلکان عمده باید بزرگ‌تر از صفر باشد.")
    .max(100_000_000, "قیمت پلکان عمده بیش از حد مجاز است.")
});

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;

const zoneSchema = z.object({
  id: z.string().trim().regex(/^[a-z0-9-]{2,64}$/, "شناسهٔ محدوده باید حروف کوچک انگلیسی، عدد یا خط تیره باشد."),
  name: z.string().trim().min(2, "نام محدوده را وارد کنید.").max(120, "نام محدوده طولانی است.")
});

const windowSchema = z.object({
  id: z.string().trim().regex(/^[a-z0-9-]{2,64}$/, "شناسهٔ بازهٔ ارسال باید حروف کوچک انگلیسی، عدد یا خط تیره باشد."),
  label: z.string().trim().min(2, "نام بازهٔ ارسال را وارد کنید.").max(100, "نام بازهٔ ارسال طولانی است."),
  start: z.string().trim().regex(timePattern, "ساعت شروع بازهٔ ارسال باید به شکل HH:MM باشد."),
  end: z.string().trim().regex(timePattern, "ساعت پایان بازهٔ ارسال باید به شکل HH:MM باشد."),
  capacity: z
    .number({ invalid_type_error: "ظرفیت بازهٔ ارسال باید عدد صحیح باشد." })
    .int("ظرفیت بازهٔ ارسال باید عدد صحیح باشد.")
    .min(0, "ظرفیت بازهٔ ارسال نمی‌تواند منفی باشد.")
    .max(100_000, "ظرفیت بازهٔ ارسال بیش از حد مجاز است."),
  zoneIds: z.array(z.string().trim().min(1, "محدودهٔ ارسال معتبر نیست.")).min(1, "دست‌کم یک محدوده برای هر بازهٔ ارسال انتخاب کنید.").max(100)
});

const patchSchema = z.object({
  bakeries: z
    .array(
      z.object({
        slug: z.string().trim().min(1, "نامک نانوایی معتبر نیست."),
        wholesaleMinOrder: z
          .number({ invalid_type_error: "حداقل سفارش عمده باید عدد صحیح باشد." })
          .int("حداقل سفارش عمده باید عدد صحیح باشد.")
          .min(1, "حداقل سفارش عمده باید دست‌کم ۱ عدد باشد.")
          .max(100_000, "حداقل سفارش عمده بیش از حد مجاز است."),
        products: z
          .array(
            z.object({
              name: z.string().trim().min(1, "نام محصول معتبر نیست."),
              wholesaleTiers: z
                .array(tierSchema)
                .max(10, "تعداد پلکان‌های قیمت هر محصول بیش از حد مجاز است.")
            })
          )
          .max(50)
      })
    )
    .max(500)
    .optional(),
  deliveryZones: z.array(zoneSchema).max(100, "تعداد محدوده‌های ارسال بیش از حد مجاز است.").optional(),
  deliveryWindows: z.array(windowSchema).max(50, "تعداد بازه‌های ارسال بیش از حد مجاز است.").optional()
});

/** دریافت تنظیمات پلکان قیمت عمده، حداقل سفارش و بازه‌های ارسال برای مدیران */
export async function GET() {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  try {
    const settings = await loadBakerySettings();
    return NextResponse.json({ ok: true, settings }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "تنظیمات عمده‌فروشی بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید."
      },
      { status: 503 }
    );
  }
}

/** ذخیرهٔ تنظیمات پلکان قیمت عمده، حداقل سفارش و بازه‌های ارسال (فقط مدیر و بالاتر) */
export async function PATCH(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;

  let current: BakerySettingsData;
  try {
    current = await loadBakerySettings();
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "تنظیمات عمده‌فروشی بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید."
      },
      { status: 503 }
    );
  }

  const before = {
    bakeries: current.bakeries.map((bakery) => ({
      slug: bakery.slug,
      wholesaleMinOrder: bakery.wholesaleMinOrder ?? 1,
      products: bakery.products.map((product) => ({
        name: product.name,
        wholesaleTiers: product.wholesaleTiers ?? []
      }))
    })),
    deliveryZones: current.deliveryZones,
    deliveryWindows: current.deliveryWindows
  };

  const nextBakeries: Bakery[] = current.bakeries.map((bakery) => ({
    ...bakery,
    products: bakery.products.map((product) => ({ ...product }))
  }));

  for (const update of input.bakeries ?? []) {
    const bakery = nextBakeries.find((item) => item.slug === update.slug);
    if (!bakery) {
      return NextResponse.json(
        { ok: false, message: `نانوایی «${update.slug}» پیدا نشد؛ صفحه را تازه کنید.` },
        { status: 404 }
      );
    }
    bakery.wholesaleMinOrder = update.wholesaleMinOrder;
    for (const productUpdate of update.products) {
      const product = bakery.products.find((item) => item.name === productUpdate.name);
      if (!product) {
        return NextResponse.json(
          { ok: false, message: `محصول «${productUpdate.name}» در نانوایی «${bakery.name}» پیدا نشد.` },
          { status: 404 }
        );
      }
      const tiers = [...productUpdate.wholesaleTiers].sort((a, b) => a.minQty - b.minQty);
      product.wholesaleTiers = tiers.length ? tiers : undefined;
    }
  }

  const next: BakerySettingsData = {
    bakeries: nextBakeries,
    deliveryZones: input.deliveryZones ?? current.deliveryZones,
    deliveryWindows: input.deliveryWindows ?? current.deliveryWindows
  };

  try {
    await saveBakerySettings(next);
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "ذخیرهٔ تنظیمات عمده‌فروشی انجام نشد؛ دوباره تلاش کنید."
      },
      { status: 400 }
    );
  }

  await logAdminAction(
    guard.admin.id,
    "update_b2b_pricing",
    "b2b_settings",
    "pricing-and-windows",
    before,
    {
      bakeries: next.bakeries.map((bakery) => ({
        slug: bakery.slug,
        wholesaleMinOrder: bakery.wholesaleMinOrder ?? 1,
        products: bakery.products.map((product) => ({
          name: product.name,
          wholesaleTiers: product.wholesaleTiers ?? []
        }))
      })),
      deliveryZones: next.deliveryZones,
      deliveryWindows: next.deliveryWindows
    },
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      settings: next,
      message: `تنظیمات عمده‌فروشی ذخیره شد؛ ${wholesaleFaDigits(next.deliveryWindows.length)} بازهٔ ارسال فعال است.`
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
