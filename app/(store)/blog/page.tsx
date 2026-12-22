import Link from "next/link";
import type { Metadata } from "next";
import { formatJalali } from "@/lib/jalali";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { fallbackArticles, type ContentArticle } from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "مجلهٔ نان تارت",
  description: "راهنمای انتخاب و نگهداری نان، داستان فرهنگ نان و روایت‌های مجتمع نان تارت در کاشمر.",
  alternates: { canonical: "/blog" }
};

export default async function BlogPage() {
  const supabase = getSupabaseAdmin();
  let articles: ContentArticle[] = [];
  let hasError = false;

  if (supabase) {
    const { data, error } = await supabase
      .from("blog_posts")
      .select("title, slug, excerpt, content, category, tags, cover_image, cover_image_alt, published_at, reading_time_minutes, meta_title, meta_description")
      .eq("status", "published")
      .order("published_at", { ascending: false });
    hasError = Boolean(error);
    articles = (data ?? []) as ContentArticle[];
  } else {
    articles = fallbackArticles;
  }

  const [lead, ...rest] = articles;

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 md:py-14">
      <header className="grid gap-6 border-b border-tart-charcoal/10 pb-8 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <p className="text-sm font-bold text-tart-red-dark">از تنور تا خانه</p>
          <h1 className="mt-2 text-3xl font-extrabold leading-tight md:text-5xl">مجلهٔ نان تارت</h1>
          <p className="mt-3 max-w-2xl text-sm leading-8 text-tart-muted">یادداشت‌هایی دربارهٔ نان روزانه، انتخاب مواد اولیه و رسم‌های نان در کاشمر.</p>
        </div>
        <Link href="/products" className="w-fit rounded-full border border-tart-charcoal/15 bg-white px-5 py-3 text-sm font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark">دیدن نان‌های امروز</Link>
      </header>

      {hasError && <p role="status" className="mt-6 rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm text-tart-red-dark">خواندن نوشته‌ها موقتاً ممکن نیست. کمی بعد دوباره تلاش کنید.</p>}

      {lead && (
        <article className="grid overflow-hidden border-b border-tart-charcoal/10 py-8 md:grid-cols-[1.1fr_0.9fr] md:gap-10 md:py-10">
          <Link href={`/blog/${lead.slug}`} className="group relative mb-6 block min-h-64 overflow-hidden bg-tart-wheat md:mb-0 md:min-h-[390px]">
            {lead.cover_image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={lead.cover_image} alt={lead.cover_image_alt ?? lead.title} className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]" />
            ) : <div className="absolute inset-0 grid place-items-center bg-tart-wheat font-latin text-sm font-bold tracking-[0.2em] text-tart-brown/70">TART BREAD</div>}
          </Link>
          <div className="flex flex-col items-start justify-center py-2">
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-tart-muted">
              {lead.category && <span className="text-tart-red-dark">{lead.category}</span>}
              <time dateTime={lead.published_at}>{formatJalali(lead.published_at, true)}</time>
              <span>{(lead.reading_time_minutes || 3).toLocaleString("fa-IR")} دقیقه مطالعه</span>
            </div>
            <h2 className="mt-4 text-2xl font-extrabold leading-[1.6] md:text-3xl">
              <Link href={`/blog/${lead.slug}`} className="transition hover:text-tart-red-dark">{lead.title}</Link>
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-8 text-tart-muted">{lead.excerpt}</p>
            <Link href={`/blog/${lead.slug}`} className="mt-6 border-b-2 border-tart-red pb-1 text-sm font-bold text-tart-red-dark">خواندن نوشته</Link>
          </div>
        </article>
      )}

      {rest.length > 0 && (
        <section className="mt-8" aria-labelledby="more-articles-title">
          <h2 id="more-articles-title" className="mb-2 text-xl font-extrabold">نوشته‌های دیگر</h2>
          <div className="divide-y divide-tart-charcoal/10">
            {rest.map((article) => (
              <article key={article.slug} className="grid gap-4 py-6 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="text-xs font-bold text-tart-red-dark">{article.category ?? "مجله"}</p>
                  <h3 className="mt-1 text-lg font-extrabold"><Link href={`/blog/${article.slug}`} className="hover:text-tart-red-dark">{article.title}</Link></h3>
                  <p className="mt-1 max-w-3xl text-sm leading-7 text-tart-muted">{article.excerpt}</p>
                </div>
                <div className="flex items-center gap-4 text-xs text-tart-muted">
                  <time dateTime={article.published_at}>{formatJalali(article.published_at, true)}</time>
                  <Link href={`/blog/${article.slug}`} aria-label={`خواندن ${article.title}`} className="font-bold text-tart-red-dark">خواندن</Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {!lead && !hasError && <p className="mt-10 border-r-4 border-tart-gold bg-white px-5 py-6 text-sm leading-8 text-tart-muted">هنوز نوشته‌ای در مجله منتشر نشده است. به‌زودی با راهنماهای تازه برمی‌گردیم.</p>}
    </div>
  );
}
