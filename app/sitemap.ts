import type { MetadataRoute } from "next";
import { fallbackArticles, staticPageDefaults } from "@/lib/content";
import { SITE_ORIGIN } from "@/lib/seo";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const publicPagePaths = ["/", "/products", "/schedule", "/blog", "/faq", "/testimonials"];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = publicPagePaths.map((path) => ({
    url: `${SITE_ORIGIN}${path}`,
    lastModified: now,
    changeFrequency: path === "/" || path === "/products" ? "daily" : "weekly",
    priority: path === "/" ? 1 : path === "/products" ? 0.9 : 0.7
  }));
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    entries.push(...fallbackArticles.map((article) => ({
      url: `${SITE_ORIGIN}/blog/${article.slug}`,
      lastModified: new Date(article.published_at),
      changeFrequency: "monthly" as const,
      priority: 0.6
    })));
    entries.push(...Object.keys(staticPageDefaults).map((slug) => ({
      url: `${SITE_ORIGIN}/${slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.5
    })));
    return entries;
  }

  const [productsResult, postsResult, pagesResult] = await Promise.all([
    supabase.from("products").select("slug, updated_at").eq("is_active", true),
    supabase.from("blog_posts").select("slug, published_at, updated_at").eq("status", "published"),
    supabase.from("static_pages").select("slug, updated_at, is_published")
  ]);

  for (const product of productsResult.data ?? []) {
    entries.push({ url: `${SITE_ORIGIN}/products/${product.slug}`, lastModified: product.updated_at ? new Date(product.updated_at) : now, changeFrequency: "weekly", priority: 0.7 });
  }
  for (const post of postsResult.data ?? []) {
    entries.push({ url: `${SITE_ORIGIN}/blog/${post.slug}`, lastModified: post.updated_at ? new Date(post.updated_at) : post.published_at ? new Date(post.published_at) : now, changeFrequency: "monthly", priority: 0.6 });
  }

  const pageRows = pagesResult.data ?? [];
  const databaseSlugs = new Set(pageRows.map((page) => page.slug));
  for (const page of pageRows) {
    if (page.is_published) entries.push({ url: `${SITE_ORIGIN}/${page.slug}`, lastModified: page.updated_at ? new Date(page.updated_at) : now, changeFrequency: "monthly", priority: 0.5 });
  }
  for (const slug of Object.keys(staticPageDefaults)) {
    if (!databaseSlugs.has(slug)) entries.push({ url: `${SITE_ORIGIN}/${slug}`, lastModified: now, changeFrequency: "monthly", priority: 0.5 });
  }

  return entries;
}
