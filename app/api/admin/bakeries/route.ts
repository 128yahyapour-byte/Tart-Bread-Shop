import { NextResponse } from "next/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import {
  BAKERY_DAY_IDS,
  loadBakeries,
  normalizeBakeryPhone,
  saveBakeries,
  type Bakery,
  type BakeryDayHours,
  type BakeryDayId
} from "@/lib/bakeries";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };

/** تبدیل مقدار عددی ورودی (عدد یا متن)؛ خالی یعنی وارد نشده و متن نامعتبر یعنی NaN */
function numberValue(value: unknown): number | undefined {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return undefined;
    return Number(trimmed);
  }
  return undefined;
}

/** تبدیل ورودی پنل به شکل استاندارد نانوایی (اعتبارسنجی کامل در saveBakeries انجام می‌شود) */
function toBakery(input: any): Bakery {
  const hoursInput = input?.hours && typeof input.hours === "object" ? input.hours : {};
  const hours = Object.fromEntries(
    BAKERY_DAY_IDS.map((day) => {
      const raw = hoursInput[day];
      const open = Boolean(raw?.open);
      return [
        day,
        {
          open,
          start: open ? String(raw?.start ?? "").trim() : "",
          end: open ? String(raw?.end ?? "").trim() : ""
        } satisfies BakeryDayHours
      ];
    })
  ) as Record<BakeryDayId, BakeryDayHours>;

  return {
    slug: String(input?.slug ?? "").trim().toLowerCase(),
    name: String(input?.name ?? "").trim(),
    owner: String(input?.owner ?? "").trim(),
    phone: normalizeBakeryPhone(String(input?.phone ?? "")),
    address: String(input?.address ?? "").trim(),
    neighborhood: String(input?.neighborhood ?? "").trim(),
    healthId: String(input?.healthId ?? "").trim(),
    healthExpiry: String(input?.healthExpiry ?? "").trim(),
    hours,
    products: Array.isArray(input?.products)
      ? input.products.map((product: any) => ({
          bread: String(product?.bread ?? ""),
          name: String(product?.name ?? "").trim(),
          wholesalePrice: numberValue(product?.wholesalePrice) as number,
          stock: numberValue(product?.stock) as number,
          wholesaleCapacity: numberValue(product?.wholesaleCapacity) as number
        }))
      : []
  };
}

function errorStatus(message: string): number {
  if (message.includes("دیسک")) return 503;
  return 400;
}

async function readBakeries(): Promise<Bakery[] | NextResponse> {
  try {
    return await loadBakeries();
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "فهرست نانوایی‌های کاشمر بارگذاری نشد." },
      { status: 503, headers: noStore }
    );
  }
}

async function persist(bakeries: Bakery[]): Promise<NextResponse | null> {
  try {
    await saveBakeries(bakeries);
    return null;
  } catch (error) {
    const message = error instanceof Error ? error.message : "ذخیرهٔ فهرست نانوایی‌ها انجام نشد؛ دوباره تلاش کنید.";
    return NextResponse.json({ ok: false, message }, { status: errorStatus(message), headers: noStore });
  }
}

/** افزودن یک نانوایی تازه به فهرست نانوایی‌های کاشمر */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff", "bakeries.edit");
  if (isGuardError(guard)) return guard;

  const body = await request.json().catch(() => null);
  const bakery = toBakery(body?.bakery ?? body);
  const list = await readBakeries();
  if (list instanceof NextResponse) return list;

  if (list.some((item) => item.slug === bakery.slug)) {
    return NextResponse.json(
      { ok: false, message: `نانوایی با نامک «${bakery.slug}» از قبل در فهرست هست.` },
      { status: 409, headers: noStore }
    );
  }

  const next = [...list, bakery];
  const failed = await persist(next);
  if (failed) return failed;

  await logAdminAction(guard.admin.id, "create_bakery", "bakery", bakery.slug, null, bakery, requestMeta(request));
  return NextResponse.json(
    { ok: true, bakery, message: "نانوایی تازه به فهرست کاشمر اضافه شد." },
    { headers: noStore }
  );
}

/** ویرایش مشخصات، ساعت‌های هفته و محصولات یک نانوایی */
export async function PATCH(request: Request) {
  const guard = await requireApiAdmin("staff", "bakeries.edit");
  if (isGuardError(guard)) return guard;

  const body = await request.json().catch(() => null);
  const bakery = toBakery(body?.bakery ?? body);
  const list = await readBakeries();
  if (list instanceof NextResponse) return list;

  const index = list.findIndex((item) => item.slug === bakery.slug);
  if (index < 0) {
    return NextResponse.json(
      { ok: false, message: "نانوایی انتخاب‌شده پیدا نشد؛ صفحه را تازه کنید و دوباره تلاش کنید." },
      { status: 404, headers: noStore }
    );
  }

  const before = list[index];
  // فیلدهای اضافه‌ای که فرم این صفحه ندارد (مثل حداقل سفارش عمده یا پلکان قیمت) حفظ می‌شوند.
  const products = bakery.products.map((product, position) => {
    const existing =
      before.products.find((item) => item.name === product.name) ?? before.products[position];
    return existing ? { ...existing, ...product } : product;
  });
  const merged: Bakery = { ...before, ...bakery, products };
  const next = list.map((item, position) => (position === index ? merged : item));
  const failed = await persist(next);
  if (failed) return failed;

  await logAdminAction(guard.admin.id, "update_bakery", "bakery", merged.slug, before, merged, requestMeta(request));
  return NextResponse.json(
    { ok: true, bakery: merged, message: "اطلاعات نانوایی در فهرست کاشمر ذخیره شد." },
    { headers: noStore }
  );
}

/** حذف یک نانوایی از فهرست کاشمر */
export async function DELETE(request: Request) {
  const guard = await requireApiAdmin("staff", "bakeries.edit");
  if (isGuardError(guard)) return guard;

  const body = await request.json().catch(() => null);
  const slug = String(body?.slug ?? "").trim().toLowerCase();
  if (!slug) {
    return NextResponse.json({ ok: false, message: "نامک نانوایی برای حذف لازم است." }, { status: 400, headers: noStore });
  }

  const list = await readBakeries();
  if (list instanceof NextResponse) return list;

  const before = list.find((item) => item.slug === slug);
  if (!before) {
    return NextResponse.json(
      { ok: false, message: "نانوایی انتخاب‌شده پیدا نشد؛ صفحه را تازه کنید و دوباره تلاش کنید." },
      { status: 404, headers: noStore }
    );
  }

  const next = list.filter((item) => item.slug !== slug);
  const failed = await persist(next);
  if (failed) return failed;

  await logAdminAction(guard.admin.id, "delete_bakery", "bakery", slug, before, null, requestMeta(request));
  return NextResponse.json(
    { ok: true, message: "نانوایی از فهرست کاشمر حذف شد." },
    { headers: noStore }
  );
}
