import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { DbClient } from "@/lib/db-client";
import { zodFirstError } from "@/lib/validation";
import { faNumber } from "@/lib/money";
import {
  isB2BRequestDate,
  isValidBakeryPhone,
  loadBakeries,
  normalizeBakeryPhone,
  type Bakery
} from "@/lib/bakeries";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  name: z
    .string({ required_error: "نام و نام خانوادگی را وارد کنید.", invalid_type_error: "نام و نام خانوادگی را وارد کنید." })
    .trim()
    .min(2, "نام و نام خانوادگی را وارد کنید.")
    .max(100, "نام و نام خانوادگی طولانی است."),
  business: z
    .string({ required_error: "نام کسب‌وکار را وارد کنید.", invalid_type_error: "نام کسب‌وکار را وارد کنید." })
    .trim()
    .min(2, "نام کسب‌وکار را وارد کنید.")
    .max(150, "نام کسب‌وکار طولانی است."),
  phone: z
    .string({ required_error: "شمارهٔ تلفن را وارد کنید.", invalid_type_error: "شمارهٔ تلفن را وارد کنید." })
    .transform((value) => normalizeBakeryPhone(value))
    .refine(isValidBakeryPhone, "شمارهٔ تلفن معتبر نیست؛ ۱۱ رقم و با ۰ شروع شود."),
  bakery: z
    .string({ required_error: "نانوایی را انتخاب کنید.", invalid_type_error: "نانوایی را انتخاب کنید." })
    .trim()
    .min(2, "نانوایی را انتخاب کنید."),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1, "محصول انتخاب‌شده معتبر نیست."),
        quantity: z
          .number({ invalid_type_error: "تعداد محصول باید عدد صحیح باشد.", required_error: "تعداد محصول را وارد کنید." })
          .int("تعداد محصول باید عدد صحیح باشد.")
          .min(1, "تعداد محصول باید دست‌کم ۱ باشد.")
          .max(100_000, "تعداد محصول بیش از حد مجاز است.")
      }),
      { invalid_type_error: "محصولات و تعداد را درست وارد کنید." }
    )
    .min(1, "دست‌کم یک محصول و تعداد آن را انتخاب کنید.")
    .max(50, "تعداد محصولات انتخابی بیش از حد مجاز است."),
  deliveryMethod: z.enum(["pickup", "courier"], {
    errorMap: () => ({ message: "روش تحویل (حضوری یا پیک) را انتخاب کنید." })
  }),
  date: z
    .string({ required_error: "تاریخ تحویل را انتخاب کنید.", invalid_type_error: "تاریخ تحویل را انتخاب کنید." })
    .refine(isB2BRequestDate, "تاریخ تحویل معتبر نیست؛ امروز یا روزهای بعد را انتخاب کنید.")
});

type WholesaleInput = z.infer<typeof bodySchema>;

type RequestItem = {
  bread: string;
  name: string;
  quantity: number;
  wholesalePrice: number;
};

const TRACKING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function createTrackingCode(): string {
  let code = "B2B-";
  for (let index = 0; index < 6; index += 1) {
    code += TRACKING_ALPHABET[randomInt(TRACKING_ALPHABET.length)];
  }
  return code;
}

async function insertRequest(
  supabase: DbClient,
  input: WholesaleInput,
  bakery: Bakery,
  items: RequestItem[]
): Promise<string | null> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const trackingCode = createTrackingCode();
    const { data, error } = await supabase
      .from("b2b_requests")
      .insert({
        tracking_code: trackingCode,
        bakery_slug: bakery.slug,
        bakery_name: bakery.name,
        contact_name: input.name,
        business_name: input.business,
        phone: input.phone,
        items: JSON.stringify(items),
        delivery_method: input.deliveryMethod,
        delivery_date: input.date
      })
      .select("id, tracking_code")
      .single();
    if (!error && data) return String(data.tracking_code);
    const duplicate = error?.code === "23505" || /duplicate key/i.test(error?.message ?? "");
    if (!duplicate) return null;
  }
  return null;
}

/** ثبت درخواست عمده‌فروشی از صفحهٔ نانوایی و دادن کد پیگیری */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "b2b-wholesale-request", 10, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد درخواست‌ها زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;

  let bakeries: Bakery[];
  try {
    bakeries = await loadBakeries();
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید."
      },
      { status: 503 }
    );
  }

  const bakery = bakeries.find((item) => item.slug === input.bakery);
  if (!bakery) {
    return NextResponse.json(
      { ok: false, message: "نانوایی انتخاب‌شده پیدا نشد؛ صفحه را تازه کنید و دوباره تلاش کنید." },
      { status: 404 }
    );
  }

  const quantities = new Map<string, number>();
  for (const item of input.items) {
    const quantity = (quantities.get(item.name) ?? 0) + item.quantity;
    if (quantity > 100_000) {
      return NextResponse.json(
        { ok: false, message: "تعداد یکی از محصولات بیش از حد مجاز است." },
        { status: 400 }
      );
    }
    quantities.set(item.name, quantity);
  }

  const items: RequestItem[] = [];
  for (const [name, quantity] of quantities) {
    const product = bakery.products.find((item) => item.name === name);
    if (!product) {
      return NextResponse.json(
        { ok: false, message: `محصول «${name}» در این نانوایی پیدا نشد؛ صفحه را تازه کنید.` },
        { status: 400 }
      );
    }
    if (product.stock <= 0) {
      return NextResponse.json(
        { ok: false, message: `«${product.name}» امروز در این نانوایی موجود نیست.` },
        { status: 409 }
      );
    }
    if (quantity > product.stock) {
      return NextResponse.json(
        {
          ok: false,
          message: `موجودی «${product.name}» برای این تعداد کافی نیست؛ حداکثر ${faNumber(product.stock)} عدد.`
        },
        { status: 409 }
      );
    }
    items.push({
      bread: product.bread,
      name: product.name,
      quantity,
      wholesalePrice: product.wholesalePrice
    });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, message: "پایگاه‌داده متصل نیست؛ کمی بعد دوباره تلاش کنید." },
      { status: 503 }
    );
  }

  const trackingCode = await insertRequest(supabase, input, bakery, items);
  if (!trackingCode) {
    return NextResponse.json(
      { ok: false, message: "ثبت درخواست عمده‌فروشی انجام نشد؛ دوباره تلاش کنید." },
      { status: 500 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      trackingCode,
      message: "درخواست عمده‌فروشی ثبت شد؛ کد پیگیری را نگه دارید."
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
