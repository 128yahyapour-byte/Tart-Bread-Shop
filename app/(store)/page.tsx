import Link from "next/link";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { missingConfigMessage, isSupabaseConfigured } from "@/lib/env";
import { formatToman } from "@/lib/money";

interface ProductRow {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  price: number;
  health_id: string | null;
  is_available_today: boolean;
}

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = getSupabaseAdmin();
  let products: ProductRow[] = [];
  let dbError: string | null = null;

  if (supabase) {
    const { data, error } = await supabase
      .from("products")
      .select("id, name, slug, short_description, price, health_id, is_available_today")
      .eq("is_active", true)
      .order("is_featured", { ascending: false })
      .limit(8);
    if (error) dbError = error.message;
    else products = (data ?? []) as ProductRow[];
  }

  return (
    <>
      <section className="relative overflow-hidden px-5 pb-16 pt-20">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 right-[-80px] h-96 w-96 rounded-full bg-tart-red/15 blur-[90px]"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 left-[-70px] h-80 w-80 rounded-full bg-tart-gold/25 blur-[90px]"
        />
        <div className="relative mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-tart-red/20 bg-tart-red/8 px-4 py-2 text-xs font-bold text-tart-red-dark">
            تنها واحد دارای شناسهٔ بهداشتی محصولات سنتی در استان
          </span>
          <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.35] md:text-5xl">
            ما نام کاشمر را با <span className="text-tart-red">نان کاشمر</span> پرآوازه می‌کنیم.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-8 text-[#3d3d3d]">
            مجتمع نان تارت کاشمر؛ از سال ۱۳۸۹ با «پخت با عشق»، نان سالم و تازه با شناسهٔ بهداشتی را با
            مجوز دانشگاه علوم پزشکی و نظارت آزمایشگاه کنترل کیفیت به سفرهٔ شما می‌آورد.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link href="/products" className="rounded-full bg-tart-red px-7 py-3.5 font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark">
              سفارش نان تازه
            </Link>
            <Link href="/about" className="rounded-full border border-tart-charcoal/12 bg-white/60 px-7 py-3.5 font-bold backdrop-blur transition hover:bg-white">
              آشنایی با مجتمع تارت
            </Link>
          </div>
          <ul className="mx-auto mt-9 flex flex-wrap justify-center gap-2.5">
            {[
              ["مجوز دانشگاه علوم پزشکی", "بهداشت تولید و توزیع"],
              ["آزمایشگاه کنترل کیفیت", "کنترل بهداشت و کیفیت"],
              ["مقام نخست دو دورهٔ پیاپی", "جشنوارهٔ ملی نان کرمان"],
              ["۱۵ اشتغال مستقیم", "کار در کنار نان، برای کاشمر"]
            ].map(([title, sub]) => (
              <li key={title} className="rounded-2xl border border-white/80 bg-white/60 px-4 py-3 text-xs font-semibold shadow-[0_4px_24px_rgba(26,26,26,.06)] backdrop-blur">
                <strong className="block">{title}</strong>
                <span className="text-tart-muted">{sub}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-10" aria-labelledby="home-products-title">
        <div className="mb-6 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">از تنور تا سفره</p>
            <h2 id="home-products-title" className="text-2xl font-extrabold">نانِ امروزِ شما</h2>
          </div>
          <Link href="/products" className="text-sm font-bold text-tart-red-dark">
            همهٔ محصولات ←
          </Link>
        </div>

        {!isSupabaseConfigured() && (
          <p className="mb-6 rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
            {missingConfigMessage()}
          </p>
        )}
        {dbError && (
          <p className="mb-6 rounded-2xl border border-dashed border-tart-red/30 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
            خطا در خواندن محصولات: {dbError}
          </p>
        )}

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <Link
              key={product.id}
              href={`/products/${product.slug}`}
              className="group flex flex-col rounded-3xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)] transition hover:-translate-y-1.5 hover:shadow-[0_12px_40px_rgba(217,38,38,.18)]"
            >
              <div className="mb-4 grid aspect-square place-items-center rounded-2xl bg-gradient-to-br from-tart-wheat to-[#efd9be]">
                <span className="font-latin text-xs font-bold text-tart-brown/70">PHOTO</span>
              </div>
              <h3 className="text-lg font-extrabold">{product.name}</h3>
              {product.short_description && (
                <p className="mt-2 line-clamp-2 text-sm leading-7 text-tart-muted">{product.short_description}</p>
              )}
              <div className="mt-4 flex items-center justify-between text-sm font-bold">
                <span className="text-tart-red-dark">
                  {product.price > 0 ? formatToman(product.price) : "قیمت روز تماس"}
                </span>
                {product.health_id && (
                  <span className="rounded-full bg-tart-green/10 px-2.5 py-1 text-[10px] text-tart-green">
                    شناسهٔ بهداشتی
                  </span>
                )}
              </div>
            </Link>
          ))}
          {isSupabaseConfigured() && !dbError && products.length === 0 && (
            <p className="col-span-full rounded-2xl border border-dashed border-tart-charcoal/15 p-8 text-center text-sm text-tart-muted">
              هنوز محصولی منتشر نشده است؛ اولین محصولات را از پنل مدیریت اضافه کنید.
            </p>
          )}
        </div>
      </section>
    </>
  );
}
