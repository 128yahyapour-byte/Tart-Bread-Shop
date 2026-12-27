"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

interface Testimonial { id: string; customer_name: string; rating: number; content: string; status: string; is_featured: boolean; created_at: string; }
const labels: Record<string, string> = { pending: "در انتظار بررسی", approved: "منتشرشده", rejected: "ردشده" };

export default function TestimonialsManager({ initial }: { initial: Testimonial[] }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function update(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    try {
      const response = await fetch(`/api/admin/testimonials/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      showAdminToast(result.ok ? "ok" : "err", result.message ?? "ذخیره انجام نشد.");
      if (result.ok) router.refresh();
    } catch { showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید."); }
    finally { setBusyId(null); }
  }

  return <div className="space-y-3">{initial.map((item) => <article key={item.id} className="rounded-2xl border border-tart-charcoal/6 bg-white p-5"><div className="flex flex-wrap items-center justify-between gap-2"><strong>{item.customer_name}</strong><span className="rounded-full bg-tart-gold/15 px-3 py-1 text-xs">{labels[item.status] ?? item.status}</span><span className="font-nums text-tart-red">{"★".repeat(item.rating)}{"☆".repeat(Math.max(0, 5 - item.rating))}</span></div><p className="mt-3 text-sm leading-7">{item.content}</p><div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={busyId === item.id} onClick={() => void update(item.id, { status: "approved" })} className="rounded-full bg-tart-green/10 px-4 py-2 text-xs font-bold text-tart-green">تأیید و انتشار</button><button type="button" disabled={busyId === item.id} onClick={() => void update(item.id, { status: "rejected" })} className="rounded-full border border-tart-red/20 px-4 py-2 text-xs font-bold text-tart-red-dark">رد</button><button type="button" disabled={busyId === item.id} onClick={() => void update(item.id, { isFeatured: !item.is_featured })} className="rounded-full border border-tart-charcoal/10 px-4 py-2 text-xs font-bold">{item.is_featured ? "برداشتن از برگزیده‌ها" : "برگزیده کن"}</button></div></article>)}{initial.length === 0 && <AdminEmptyState title="بازخوردی برای بررسی نیست." description="بازخورد مشتریان از صفحهٔ اصلی سایت ثبت می‌شود و پس از تأیید شما در همان صفحه نمایش داده می‌شود." action={{ label: "دیدن صفحهٔ اصلی سایت", href: "/" }} />}</div>;
}
