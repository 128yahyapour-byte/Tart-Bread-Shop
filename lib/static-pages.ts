import { unstable_cache } from "next/cache";
import { staticPageDefaults } from "@/lib/content";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export type StaticPageRecord = {
  slug: string;
  title: string;
  content: string | null;
  meta_title: string | null;
  meta_description: string | null;
  is_published: boolean;
  image?: string;
  imageAlt?: string;
  description?: string;
};

/**
 * خواندن یک صفحهٔ ثابت از پایگاه‌دادهٔ فروشگاه؛ اگر ردیف در پایگاه‌داده نبود
 * یا پایگاه‌داده متصل نبود، همان محتوای پیش‌فرض داخلی در lib/content.ts برمی‌گردد.
 */
export async function getStaticPageRecord(slug: string): Promise<StaticPageRecord | null> {
  const supabase = getSupabaseAdmin();
  if (supabase) {
    const { data } = await supabase
      .from("static_pages")
      .select("slug, title, content, meta_title, meta_description, is_published")
      .eq("slug", slug)
      .maybeSingle();
    if (data) {
      if (!data.is_published) return null;
      const fallback = staticPageDefaults[slug];
      return {
        ...(data as any),
        image: fallback?.image,
        imageAlt: fallback?.imageAlt,
        description: fallback?.description
      };
    }
  }

  const fallback = staticPageDefaults[slug];
  if (!fallback) return null;
  return {
    slug,
    title: fallback.title,
    content: fallback.content,
    meta_title: null,
    meta_description: null,
    is_published: true,
    image: fallback.image,
    imageAlt: fallback.imageAlt,
    description: fallback.description
  };
}

/** نسخهٔ کش‌دار پنج دقیقه‌ای برای صفحه‌های عمومی؛ خطاها را از میان می‌گذارد تا کش نشوند. */
export const getStaticPageRecordCached = unstable_cache(
  async (slug: string): Promise<StaticPageRecord | null> => getStaticPageRecord(slug),
  ["tart-static-page", "v1"],
  { revalidate: 300, tags: ["content"] }
);
