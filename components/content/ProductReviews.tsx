"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatJalali } from "@/lib/jalali";

type ProductReview = { id: string; rating: number; title: string | null; content: string | null; created_at: string; is_verified_purchase: boolean; admin_reply: string | null };

export default function ProductReviews({
  productId,
  ratingAverage,
  ratingCount,
  reviews
}: {
  productId: string;
  ratingAverage: number;
  ratingCount: number;
  reviews: ProductReview[];
}) {
  const [orderNumber, setOrderNumber] = useState("");
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [message, setMessage] = useState("");
  const [loginRequired, setLoginRequired] = useState(false);
  const [busy, setBusy] = useState(false);
  const pathname = usePathname();
  const loginHref = `/login?next=${encodeURIComponent(pathname || "/products")}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    setLoginRequired(false);
    try {
      const response = await fetch(`/api/products/${productId}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, rating, title, content })
      });
      const result = await response.json();
      setMessage(result.message ?? "ثبت نظر انجام نشد.");
      setLoginRequired(response.status === 401);
      if (response.ok && result.ok) {
        setOrderNumber("");
        setTitle("");
        setContent("");
        setRating(5);
      }
    } catch {
      setMessage("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-14 border-t border-tart-charcoal/10 pt-8" aria-labelledby="product-reviews-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">نظر خریداران</p>
          <h2 id="product-reviews-title" className="mt-1 text-2xl font-extrabold">تجربهٔ این نان</h2>
        </div>
        <div className="text-sm">
          {ratingCount > 0 ? <p><span className="font-nums text-tart-gold">★</span> <strong>{ratingAverage.toLocaleString("fa-IR", { maximumFractionDigits: 1 })}</strong><span className="mr-2 text-tart-muted">از {ratingCount.toLocaleString("fa-IR")} نظر تأییدشده</span></p> : <p className="text-xs text-tart-muted">هنوز نظری منتشر نشده است.</p>}
        </div>
      </div>

      {reviews.length > 0 && (
        <div className="mt-5 divide-y divide-tart-charcoal/10 border-y border-tart-charcoal/10">
          {reviews.map((review) => (
            <article key={review.id} className="py-5">
              <div className="flex flex-wrap items-center gap-3">
                <span aria-label={`امتیاز ${review.rating} از ۵`} className="font-nums tracking-wider text-tart-gold">{"★".repeat(review.rating)}{"☆".repeat(Math.max(0, 5 - review.rating))}</span>
                {review.is_verified_purchase && <span className="rounded-full bg-tart-green/10 px-2.5 py-1 text-[10px] font-bold text-tart-green">خرید تأییدشده</span>}
                <time dateTime={review.created_at} className="text-xs text-tart-muted">{formatJalali(review.created_at, true)}</time>
              </div>
              {review.title && <h3 className="mt-2 font-bold">{review.title}</h3>}
              {review.content && <p className="mt-1 whitespace-pre-wrap text-sm leading-8 text-tart-muted">{review.content}</p>}
              {review.admin_reply && <div className="mt-3 border-r-2 border-tart-gold pr-3 text-sm leading-7"><strong className="text-tart-brown">پاسخ مجتمع</strong><p className="text-tart-muted">{review.admin_reply}</p></div>}
            </article>
          ))}
        </div>
      )}

      <details className="mt-6 rounded-2xl border border-tart-charcoal/10 bg-white p-5">
        <summary className="cursor-pointer text-sm font-extrabold">ثبت نظر برای این محصول</summary>
        <p className="mt-2 text-xs leading-6 text-tart-muted">نظر فقط برای مشتری واردشده و سفارش تحویل‌شدهٔ همین محصول پذیرفته می‌شود و پیش از انتشار بررسی خواهد شد.</p>
        <form onSubmit={(event) => void submit(event)} className="mt-4 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold">شمارهٔ سفارش
              <input dir="ltr" value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} required maxLength={20} className="mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm font-normal" />
            </label>
            <label className="block text-xs font-bold">امتیاز
              <select value={rating} onChange={(event) => setRating(Number(event.target.value))} className="mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm font-normal">
                {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value.toLocaleString("fa-IR")} از ۵</option>)}
              </select>
            </label>
          </div>
          <label className="block text-xs font-bold">عنوان نظر (اختیاری)
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={255} className="mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm font-normal" />
          </label>
          <label className="block text-xs font-bold">متن نظر
            <textarea value={content} onChange={(event) => setContent(event.target.value)} minLength={10} maxLength={1500} rows={4} required className="mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm font-normal" />
          </label>
          {message && <p role="status" className="rounded-xl bg-tart-gold/10 p-3 text-sm text-tart-brown">{message} {loginRequired && <Link href={loginHref} className="font-bold text-tart-red-dark">ورود به حساب</Link>}</p>}
          <button type="submit" disabled={busy} className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? "در حال ثبت…" : "ارسال نظر برای بررسی"}</button>
        </form>
      </details>
    </section>
  );
}
