import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import MarkdownContent from "@/components/content/MarkdownContent";
import { getStaticPageRecordCached } from "@/lib/static-pages";
import { cleanBrandTitle } from "@/lib/seo";
import { getWhatsAppUrl } from "@/lib/whatsapp";

type PageProps = { params: { slug: string } };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const page = await getStaticPageRecordCached(params.slug);
  if (!page) return { title: "صفحه پیدا نشد" };
  return {
    title: cleanBrandTitle(page.meta_title || page.title),
    description: page.meta_description || page.description || undefined,
    alternates: { canonical: `/${page.slug}` }
  };
}

export default async function StaticContentPage({ params }: PageProps) {
  const page = await getStaticPageRecordCached(params.slug);
  if (!page) notFound();
  const whatsappUrl = params.slug === "contact"
    ? await getWhatsAppUrl("سلام، برای سفارش یا اطلاعات محصولات نان تارت پیام می‌دهم.")
    : null;

  return (
    <article className="mx-auto max-w-5xl px-5 py-10 md:py-14">
      <nav aria-label="مسیر" className="mb-6 text-xs text-tart-muted">
        <Link href="/" className="hover:text-tart-red-dark">خانه</Link><span className="mx-2">/</span>
        <span>{page.title}</span>
      </nav>
      <header className="max-w-3xl border-r-4 border-tart-red pr-5">
        <p className="text-sm font-bold text-tart-red-dark">مجتمع نان تارت · کاشمر</p>
        <h1 className="mt-2 text-3xl font-extrabold leading-tight md:text-5xl">{page.title}</h1>
        {page.description && <p className="mt-3 text-sm leading-8 text-tart-muted">{page.description}</p>}
      </header>
      {page.image && (
        <figure className="mt-8 max-h-[520px] overflow-hidden bg-tart-wheat">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={page.image} alt={page.imageAlt || page.title} className="max-h-[520px] w-full object-cover" />
        </figure>
      )}
      <div className="mt-8 max-w-3xl">
        <MarkdownContent content={page.content} />
      </div>
      {params.slug === "contact" && !whatsappUrl && (
        <p className="mt-6 max-w-3xl text-xs leading-6 text-tart-muted">شمارهٔ همراه واتساپ هنوز در تنظیمات شبکه‌های اجتماعی ثبت نشده است؛ برای تماس، از شمارهٔ تلفن همین صفحه استفاده کنید.</p>
      )}
      {params.slug === "contact" && whatsappUrl && (
        <div className="mt-8 max-w-3xl rounded-2xl border border-tart-green/20 bg-white p-5">
          <h2 className="text-lg font-extrabold">پیام در واتساپ</h2>
          <p className="mt-1 text-sm leading-7 text-tart-muted">برای هماهنگی سفارش یا پرسش دربارهٔ نان‌ها، به مجتمع پیام بدهید.</p>
          <a href={whatsappUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex rounded-full bg-tart-green px-6 py-3 text-sm font-bold text-white">گفت‌وگو در واتساپ</a>
        </div>
      )}
      {(params.slug === "shipping" || params.slug === "privacy" || params.slug === "terms") && (
        <nav aria-label="صفحه‌های اطلاعاتی" className="mt-10 flex flex-wrap gap-2 border-t border-tart-charcoal/10 pt-6 text-xs font-bold">
          <Link href="/shipping" className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 hover:border-tart-red/40">شرایط ارسال و بازگشت</Link>
          <Link href="/privacy" className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 hover:border-tart-red/40">حریم خصوصی</Link>
          <Link href="/terms" className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 hover:border-tart-red/40">قوانین استفاده و خرید</Link>
        </nav>
      )}
    </article>
  );
}
