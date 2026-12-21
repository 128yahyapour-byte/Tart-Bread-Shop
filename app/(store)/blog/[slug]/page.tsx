import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MarkdownContent from "@/components/content/MarkdownContent";
import { fallbackArticles, type ContentArticle } from "@/lib/content";
import { formatJalali } from "@/lib/jalali";
import { SITE_ORIGIN, cleanBrandTitle, safeJsonLd } from "@/lib/seo";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type PageProps = { params: { slug: string } };

async function getArticle(slug: string): Promise<ContentArticle | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return fallbackArticles.find((article) => article.slug === slug) ?? null;

  const { data } = await supabase
    .from("blog_posts")
    .select("title, slug, excerpt, content, category, tags, cover_image, cover_image_alt, published_at, reading_time_minutes, meta_title, meta_description")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  return data as ContentArticle | null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const article = await getArticle(params.slug);
  if (!article) return { title: "نوشته پیدا نشد" };
  return {
    title: cleanBrandTitle(article.meta_title) || article.title,
    description: article.meta_description || article.excerpt || undefined,
    alternates: { canonical: `/blog/${article.slug}` },
    openGraph: {
      type: "article",
      title: cleanBrandTitle(article.meta_title) || article.title,
      description: article.meta_description || article.excerpt || undefined,
      publishedTime: article.published_at || undefined,
      images: article.cover_image ? [{ url: article.cover_image, alt: article.cover_image_alt || article.title }] : undefined
    }
  };
}

export default async function BlogArticlePage({ params }: PageProps) {
  const article = await getArticle(params.slug);
  if (!article) notFound();

  const articleUrl = `${SITE_ORIGIN}/blog/${article.slug}`;
  const articleImage = article.cover_image ? new URL(article.cover_image, SITE_ORIGIN).toString() : undefined;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.excerpt || undefined,
    image: articleImage ? [articleImage] : undefined,
    datePublished: article.published_at || undefined,
    dateModified: article.published_at || undefined,
    author: { "@type": "Organization", name: "مجتمع نان تارت" },
    publisher: { "@type": "Organization", name: "مجتمع نان تارت", url: SITE_ORIGIN },
    mainEntityOfPage: articleUrl
  };

  return (
    <article className="mx-auto max-w-4xl px-5 py-10 md:py-14">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }} />
      <nav aria-label="مسیر" className="mb-7 text-xs text-tart-muted">
        <Link href="/" className="hover:text-tart-red-dark">خانه</Link><span className="mx-2">/</span>
        <Link href="/blog" className="hover:text-tart-red-dark">مجله</Link><span className="mx-2">/</span>
        <span>{article.title}</span>
      </nav>
      <header className="max-w-3xl">
        <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-tart-muted">
          {article.category && <span className="text-tart-red-dark">{article.category}</span>}
          <time dateTime={article.published_at}>{formatJalali(article.published_at, true)}</time>
          <span>{(article.reading_time_minutes || 3).toLocaleString("fa-IR")} دقیقه مطالعه</span>
        </div>
        <h1 className="mt-4 text-3xl font-extrabold leading-[1.6] md:text-5xl">{article.title}</h1>
        {article.excerpt && <p className="mt-4 text-base leading-9 text-tart-muted">{article.excerpt}</p>}
        {article.tags?.length ? <ul className="mt-5 flex flex-wrap gap-2" aria-label="برچسب‌ها">{article.tags.map((tag) => <li key={tag} className="rounded-full bg-tart-wheat px-3 py-1 text-xs text-tart-brown">{tag}</li>)}</ul> : null}
      </header>
      {article.cover_image && (
        <figure className="mt-8 overflow-hidden bg-tart-wheat">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={article.cover_image} alt={article.cover_image_alt || article.title} className="max-h-[540px] w-full object-cover" />
        </figure>
      )}
      <div className="mx-auto mt-9 max-w-3xl">
        <MarkdownContent content={article.content} />
      </div>
      <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-tart-charcoal/10 pt-6">
        <Link href="/blog" className="text-sm font-bold text-tart-red-dark">بازگشت به مجله</Link>
        <Link href="/products" className="rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">دیدن نان‌های تارت</Link>
      </footer>
    </article>
  );
}
