import { redirect } from "next/navigation";
import Link from "next/link";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";

export const dynamic = "force-dynamic";
export const metadata = { title: "نظرهای من" };

type ReviewRow = {
  id: string;
  product_id: string;
  rating: number;
  title: string | null;
  content: string | null;
  status: string;
  admin_reply: string | null;
  created_at: string;
  products: { name: string | null; slug: string | null } | null;
};

function Stars({ rating }: { rating: number }) {
  const value = Math.max(0, Math.min(5, Number(rating) || 0));
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`امتیاز ${value.toLocaleString("fa-IR", { useGrouping: false })} از ۵`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <svg
          key={star}
          viewBox="0 0 24 24"
          aria-hidden="true"
          className={`h-4 w-4 ${star <= value ? "text-tart-gold" : "text-tart-charcoal/15"}`}
          fill="currentColor"
        >
          <path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9L12 2.5Z" />
        </svg>
      ))}
    </span>
  );
}

function ReviewCard({ review }: { review: ReviewRow }) {
  const slug = review.products?.slug;
  const productName = review.products?.name ?? "محصول";
  return (
    <article className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_20px_rgba(26,26,26,.04)]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {slug ? (
          <Link href={`/products/${slug}`} className="text-sm font-extrabold hover:text-tart-red">{productName}</Link>
        ) : (
          <span className="text-sm font-extrabold">{productName}</span>
        )}
        <span className="text-xs text-tart-muted">{formatJalali(review.created_at, true)}</span>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <Stars rating={review.rating} />
        {review.title && <strong className="text-xs font-bold">{review.title}</strong>}
      </div>
      {review.content && <p className="mt-3 text-sm leading-7 text-tart-charcoal/80">{review.content}</p>}
      {review.admin_reply && (
        <div className="mt-3 rounded-xl bg-tart-cream/70 p-3">
          <p className="text-xs font-extrabold text-tart-red-dark">پاسخ نان تارت</p>
          <p className="mt-1 text-sm leading-7 text-tart-charcoal/80">{review.admin_reply}</p>
        </div>
      )}
      {slug && (
        <Link href={`/products/${slug}`} className="mt-3 inline-block text-xs font-bold text-tart-red-dark hover:text-tart-red">
          دیدن صفحهٔ محصول
        </Link>
      )}
    </article>
  );
}

export default async function AccountReviewsPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/reviews");
  const supabase = getSupabaseAdmin();

  let reviews: ReviewRow[] = [];
  let loadFailed = false;
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("product_reviews")
        .select("id, product_id, rating, title, content, status, admin_reply, created_at, products(name, slug)")
        .eq("customer_id", session.customer.id)
        .order("created_at", { ascending: false });
      if (error) loadFailed = true;
      else reviews = (data ?? []) as unknown as ReviewRow[];
    } catch {
      loadFailed = true;
    }
  }

  const sections: { key: string; label: string; intro: string; items: ReviewRow[] }[] = [
    { key: "pending", label: "در انتظار بررسی", intro: "نظرهایی که ثبت کرده‌اید و بعد از تأیید در صفحهٔ محصول نمایش داده می‌شوند.", items: [] },
    { key: "approved", label: "تأییدشده", intro: "نظرهایی که تأیید شده و در صفحهٔ محصول منتشر شده‌اند.", items: [] },
    { key: "other", label: "ردشده", intro: "نظرهایی که منتشر نشده‌اند.", items: [] }
  ];
  for (const review of reviews) {
    if (review.status === "approved") sections[1].items.push(review);
    else if (review.status === "pending" || !review.status) sections[0].items.push(review);
    else sections[2].items.push(review);
  }
  const visibleSections = sections.filter((section) => section.items.length > 0);

  return (
    <section className="rounded-2xl border border-tart-charcoal/6 bg-tart-cream/40 p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="my-reviews-title">
      <div className="mb-5">
        <p className="text-xs font-bold text-tart-red-dark">دیدگاه‌های شما</p>
        <h2 id="my-reviews-title" className="mt-1 text-2xl font-extrabold">نظرهای من</h2>
        <p className="mt-2 text-sm leading-7 text-tart-muted">
          نظرهایی که دربارهٔ نان‌های خریداری‌شده ثبت کرده‌اید، همراه با وضعیت بررسی و پاسخ نان تارت.
        </p>
      </div>

      {loadFailed ? (
        <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white px-5 py-8 text-center text-sm text-tart-muted">
          نمایش نظرها در حال حاضر ممکن نیست؛ کمی بعد دوباره تلاش کنید.
        </p>
      ) : visibleSections.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white px-5 py-12 text-center">
          <span aria-hidden="true" className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-tart-cream text-tart-red">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8L12 3.5Z" />
            </svg>
          </span>
          <h3 className="mt-4 text-lg font-extrabold">هنوز نظری ثبت نکرده‌اید</h3>
          <p className="mt-2 text-sm leading-7 text-tart-muted">
            بعد از تحویل سفارش، از صفحهٔ محصول موردعلاقه‌تان امتیاز و نظر بدهید تا اینجا ببینید.
          </p>
          <Link href="/products" className="mt-5 inline-flex rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
            دیدن نان‌ها
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {visibleSections.map((section) => (
            <div key={section.key}>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-extrabold">{section.label}</h3>
                <span className="rounded-full bg-white px-3 py-1 text-[11px] font-bold text-tart-muted">{section.items.length.toLocaleString("fa-IR")} نظر</span>
              </div>
              <p className="mb-4 text-xs leading-6 text-tart-muted">{section.intro}</p>
              <div className="grid gap-4 sm:grid-cols-2">
                {section.items.map((review) => (
                  <ReviewCard key={review.id} review={review} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
