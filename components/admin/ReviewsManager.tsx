"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

interface Review {
  id: string;
  rating: number;
  title: string | null;
  content: string | null;
  status: string;
  is_verified_purchase: boolean;
  admin_reply: string | null;
  products?: { name: string } | null;
  customers?: { full_name: string } | null;
  orders?: { order_number: string } | null;
}

const labels: Record<string, string> = {
  pending: "در انتظار بررسی",
  approved: "منتشرشده",
  rejected: "ردشده"
};

export default function ReviewsManager({ initial }: { initial: Review[] }) {
  const router = useRouter();
  const [replies, setReplies] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.map((review) => [review.id, review.admin_reply ?? ""]))
  );
  const [busyId, setBusyId] = useState<string | null>(null);

  async function save(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    try {
      const response = await fetch(`/api/admin/reviews/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const result = await response.json();
      showAdminToast(result.ok ? "ok" : "err", result.message ?? "ذخیره انجام نشد.");
      if (result.ok) router.refresh();
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      {initial.map((review) => (
        <article key={review.id} className="rounded-2xl border border-tart-charcoal/6 bg-white p-5">
          <div className="flex flex-wrap items-center gap-2">
            <strong>{review.products?.name ?? "محصول"}</strong>
            <span aria-label={`امتیاز ${review.rating} از ۵`} className="font-nums text-tart-red">{"★".repeat(review.rating)}{"☆".repeat(Math.max(0, 5 - review.rating))}</span>
            <span className="rounded-full bg-tart-gold/15 px-3 py-1 text-[10px]">{labels[review.status] ?? review.status}</span>
            {review.is_verified_purchase && <span className="rounded-full bg-tart-green/10 px-3 py-1 text-[10px] text-tart-green">خریدار تأییدشده</span>}
          </div>
          <p className="mt-2 text-xs text-tart-muted">{review.customers?.full_name ?? "مشتری"} · سفارش {review.orders?.order_number ?? "—"}</p>
          {review.title && <h2 className="mt-3 font-bold">{review.title}</h2>}
          <p className="mt-2 whitespace-pre-wrap text-sm leading-7">{review.content}</p>
          <label className="mt-4 block text-xs font-bold">
            پاسخ مجتمع
            <textarea
              value={replies[review.id] ?? ""}
              onChange={(event) => setReplies({ ...replies, [review.id]: event.target.value })}
              maxLength={2000}
              rows={3}
              className="mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm font-normal"
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={busyId === review.id} onClick={() => void save(review.id, { status: "approved" })} className="rounded-full bg-tart-green/10 px-4 py-2 text-xs font-bold text-tart-green">تأیید و انتشار</button>
            <button type="button" disabled={busyId === review.id} onClick={() => void save(review.id, { status: "rejected" })} className="rounded-full border border-tart-red/20 px-4 py-2 text-xs font-bold text-tart-red-dark">رد نظر</button>
            <button type="button" disabled={busyId === review.id} onClick={() => void save(review.id, { adminReply: replies[review.id] ?? "" })} className="rounded-full border border-tart-charcoal/10 px-4 py-2 text-xs font-bold">ذخیرهٔ پاسخ</button>
          </div>
        </article>
      ))}
      {!initial.length && (
        <AdminEmptyState
          title="نظری برای بررسی ندارید."
          description="نظرها پس از خرید و تحویل، از سوی مشتریان در صفحهٔ محصول ثبت می‌شوند و این‌جا برای تأیید و پاسخ دیده می‌شوند."
          action={{ label: "دیدن محصولات", href: "/admin/products" }}
        />
      )}
    </div>
  );
}
