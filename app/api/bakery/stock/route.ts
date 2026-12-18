import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { faNumber } from "@/lib/money";
import { getBakerySession } from "@/lib/bakery-panel";
import { loadBakeries, saveBakeries } from "@/lib/bakeries";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  product: z
    .string({ required_error: "محصول انتخاب‌شده معتبر نیست.", invalid_type_error: "محصول انتخاب‌شده معتبر نیست." })
    .trim()
    .min(1, "محصول انتخاب‌شده معتبر نیست."),
  stock: z
    .number({ invalid_type_error: "موجودی باید عدد صحیح باشد.", required_error: "موجودی را وارد کنید." })
    .int("موجودی باید عدد صحیح باشد.")
    .min(0, "موجودی نمی‌تواند منفی باشد.")
    .max(100_000, "موجودی بیش از حد مجاز است.")
});

/** ویرایش موجودی روزانهٔ یک محصول نانوایی خودِ صاحب نشست — بی‌درنگ در /b2b دیده می‌شود */
export async function POST(request: Request) {
  const session = await getBakerySession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد پنل نانوایی شوید." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const { product: productName, stock } = parsed.data;

  let bakeries;
  try {
    bakeries = await loadBakeries();
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "خواندن فهرست نانوایی‌ها انجام نشد." },
      { status: 503 }
    );
  }

  const index = bakeries.findIndex((item) => item.slug === session.bakery.slug);
  if (index === -1) {
    return NextResponse.json({ ok: false, message: "نانوایی شما در فهرست پیدا نشد؛ با پنل مدیریت تماس بگیرید." }, { status: 404 });
  }
  const productIndex = bakeries[index].products.findIndex((item) => item.name === productName);
  if (productIndex === -1) {
    return NextResponse.json({ ok: false, message: "محصول در این نانوایی پیدا نشد؛ صفحه را تازه کنید." }, { status: 404 });
  }

  const previous = bakeries[index].products[productIndex];
  if (previous.wholesaleCapacity > 0 && stock > previous.wholesaleCapacity) {
    return NextResponse.json(
      { ok: false, message: `موجودی «${productName}» نباید از ظرفیت عمده‌فروشی (${faNumber(previous.wholesaleCapacity)}) بیشتر باشد.` },
      { status: 400 }
    );
  }

  bakeries[index].products[productIndex] = { ...previous, stock };
  try {
    await saveBakeries(bakeries);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "ذخیرهٔ موجودی انجام نشد؛ دوباره تلاش کنید." },
      { status: 500 }
    );
  }

  await logAdminAction(
    null,
    "bakery.stock_update",
    "bakery",
    null,
    { bakery: session.bakery.slug, product: productName, stock: previous.stock },
    { product: productName, stock },
    requestMeta(request)
  );

  return NextResponse.json({ ok: true, stock, message: `موجودی «${productName}» به ${faNumber(stock)} رسید.` });
}
