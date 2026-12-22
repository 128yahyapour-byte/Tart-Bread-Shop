import type { Metadata } from "next";
import TestimonialsForm from "@/components/content/TestimonialsForm";
import { formatJalali } from "@/lib/jalali";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "بازخورد مشتریان",
  description: "تجربهٔ مشتریان مجتمع نان تارت از نان تازه، سفارش و خدمات؛ نظر خود را هم با ما در میان بگذارید.",
  alternates: { canonical: "/testimonials" }
};

type Testimonial = { id: string; customer_name: string; rating: number; content: string; created_at: string };

export default async function TestimonialsPage() {
  const supabase = getSupabaseAdmin();
  let testimonials: Testimonial[] = [];
  let hasError = false;
  if (supabase) {
    const { data, error } = await supabase
      .from("testimonials")
      .select("id, customer_name, rating, content, created_at")
      .eq("status", "approved")
      .order("is_featured", { ascending: false })
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: false });
    testimonials = (data ?? []) as Testimonial[];
    hasError = Boolean(error);
  }

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <header className="grid gap-5 border-b border-tart-charcoal/10 pb-8 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <p className="text-sm font-bold text-tart-red-dark">از زبان مشتریان</p>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight md:text-5xl">نان خوب، تجربهٔ خوب</h1>
          <p className="mt-3 max-w-2xl text-sm leading-8 text-tart-muted">بازخوردهای تأییدشدهٔ مشتریان را بخوانید و تجربهٔ خودتان را برای بررسی با ما در میان بگذارید.</p>
        </div>
        <a href="tel:+985155253510" className="w-fit rounded-full border border-tart-charcoal/15 bg-white px-5 py-3 text-sm font-bold hover:border-tart-red/40 hover:text-tart-red-dark">تماس با تارت · ۰۵۱-۵۵۲۵۳۵۱۰</a>
      </header>

      {hasError && <p role="status" className="mt-6 rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm text-tart-red-dark">بازخوردها موقتاً بارگذاری نشدند. کمی بعد دوباره تلاش کنید.</p>}

      <div className="mt-8 grid gap-10 lg:grid-cols-[1fr_360px]">
        <section aria-labelledby="testimonials-title">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="testimonials-title" className="text-xl font-extrabold">تجربه‌های منتشرشده</h2>
            <span className="text-xs text-tart-muted">{testimonials.length.toLocaleString("fa-IR")} بازخورد</span>
          </div>
          {testimonials.length ? (
            <div className="divide-y divide-tart-charcoal/10 border-y border-tart-charcoal/10">
              {testimonials.map((item) => (
                <article key={item.id} className="grid gap-3 py-6 sm:grid-cols-[150px_1fr]">
                  <div>
                    <p className="font-extrabold">{item.customer_name}</p>
                    <time dateTime={item.created_at} className="mt-1 block text-xs text-tart-muted">{formatJalali(item.created_at, true)}</time>
                  </div>
                  <div>
                    <p aria-label={`امتیاز ${item.rating} از ۵`} className="font-nums tracking-[0.15em] text-tart-gold">{"★".repeat(item.rating)}{"☆".repeat(Math.max(0, 5 - item.rating))}</p>
                    <blockquote className="mt-2 text-sm leading-8 text-tart-charcoal">«{item.content}»</blockquote>
                  </div>
                </article>
              ))}
            </div>
          ) : !hasError ? (
            <p className="border-y border-dashed border-tart-charcoal/15 px-5 py-8 text-sm leading-8 text-tart-muted">هنوز بازخوردی برای نمایش منتشر نشده است. اگر مشتری تارت هستید، تجربه‌تان را برای ما بنویسید.</p>
          ) : null}
        </section>
        <aside className="lg:sticky lg:top-24 lg:self-start"><TestimonialsForm /></aside>
      </div>
    </div>
  );
}
