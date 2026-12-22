import type { Metadata } from "next";
import { fallbackFaqs, type ContentFaq } from "@/lib/content";
import { safeJsonLd } from "@/lib/seo";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "پرسش‌های متداول",
  description: "پاسخ پرسش‌های رایج دربارهٔ محصولات، ثبت سفارش، ارسال و کیفیت نان مجتمع نان تارت.",
  alternates: { canonical: "/faq" }
};

export default async function FaqPage() {
  const supabase = getSupabaseAdmin();
  let faqs: ContentFaq[] = [];
  let hasError = false;
  if (supabase) {
    const { data, error } = await supabase
      .from("faqs")
      .select("id, question, answer, category")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    faqs = (data ?? []) as ContentFaq[];
    hasError = Boolean(error);
  } else {
    faqs = fallbackFaqs;
  }

  const grouped = faqs.reduce<Record<string, ContentFaq[]>>((result, faq) => {
    const category = faq.category || "عمومی";
    if (!result[category]) result[category] = [];
    result[category].push(faq);
    return result;
  }, {});
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer }
    }))
  };

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 md:py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <header className="max-w-2xl border-r-4 border-tart-red pr-5">
        <p className="text-sm font-bold text-tart-red-dark">پاسخ روشن، سفارش آسان</p>
        <h1 className="mt-2 text-3xl font-extrabold leading-tight md:text-5xl">پرسش‌های متداول</h1>
        <p className="mt-3 text-sm leading-8 text-tart-muted">دربارهٔ کیفیت نان، شیوهٔ سفارش و تحویل؛ اگر پاسخ‌تان را پیدا نکردید، با ما تماس بگیرید.</p>
      </header>
      {hasError && <p role="status" className="mt-6 rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm text-tart-red-dark">پرسش‌ها موقتاً بارگذاری نشدند. کمی بعد دوباره تلاش کنید.</p>}
      <div className="mt-9 grid gap-10 md:grid-cols-[180px_1fr]">
        <aside className="text-sm text-tart-muted">
          <p className="font-bold text-tart-charcoal">موضوع‌ها</p>
          <ul className="mt-3 space-y-2">{Object.keys(grouped).map((category) => <li key={category}>{category}</li>)}</ul>
        </aside>
        <div className="space-y-8">
          {Object.entries(grouped).map(([category, items]) => (
            <section key={category} aria-labelledby={`faq-${category}`}>
              <h2 id={`faq-${category}`} className="mb-3 border-b border-tart-charcoal/10 pb-2 text-lg font-extrabold">{category}</h2>
              <div className="divide-y divide-tart-charcoal/10">
                {items.map((faq) => (
                  <details key={faq.id} className="group py-4">
                    <summary className="flex cursor-pointer list-none items-start justify-between gap-4 text-sm font-bold marker:hidden [&::-webkit-details-marker]:hidden">
                      <span>{faq.question}</span>
                      <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-tart-charcoal/15 text-tart-red-dark transition group-open:rotate-45">+</span>
                    </summary>
                    <p className="max-w-3xl pt-3 text-sm leading-8 text-tart-muted">{faq.answer}</p>
                  </details>
                ))}
              </div>
            </section>
          ))}
          {!faqs.length && !hasError && <p className="border-r-4 border-tart-gold bg-white px-5 py-6 text-sm leading-8 text-tart-muted">در حال حاضر پرسشی برای نمایش نداریم.</p>}
        </div>
      </div>
    </div>
  );
}
