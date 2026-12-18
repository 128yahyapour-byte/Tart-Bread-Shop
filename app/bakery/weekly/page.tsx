import type { Metadata } from "next";
import Link from "next/link";
import { getBakerySession } from "@/lib/bakery-panel";
import BakeryLogin from "@/components/bakery/BakeryLogin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { tehranToday } from "@/lib/admin/tehran";
import { shiftDate, SUBSCRIPTION_WEEKDAYS } from "@/lib/subscriptions";
import { formatJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import { formatBakeryPhone, bakeryPhoneHref } from "@/lib/bakeries";
import {
  B2B_WEEKLY_DRAFT_STATUS_CLASSES,
  B2B_WEEKLY_DRAFT_STATUS_LABELS,
  effectiveB2BWeeklyDraftStatus,
  parseB2BWeeklyDraftItems,
  type B2BWeeklyDraftStatus
} from "@/lib/b2b-weekly";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "برنامهٔ هفتهٔ آینده | پنل نانوایی نان تارت",
  robots: { index: false, follow: false }
};

type DraftRow = {
  id: string;
  weekly_order_id: string;
  delivery_date: string;
  weekday: number;
  status: string;
  items: unknown;
  total: number;
  expires_at: string;
};

type OrderRow = {
  id: string;
  business_name: string;
  phone: string;
  delivery_method: string;
  delivery_time_slot: string;
  delivery_address: string | null;
};

export default async function BakeryWeeklyPage() {
  const session = await getBakerySession();
  if (!session) {
    return <BakeryLogin />;
  }

  const { bakery } = session;
  const today = tehranToday();
  const until = shiftDate(today, 7);
  const supabase = getSupabaseAdmin();
  let orders = new Map<string, OrderRow>();
  let drafts: DraftRow[] = [];
  let dbError = "";

  if (!supabase) {
    dbError = "پایگاه‌داده متصل نیست؛ برنامهٔ هفتهٔ آینده نمایش داده نمی‌شود.";
  } else {
    const { data: orderRows, error: orderError } = await supabase
      .from("b2b_weekly_orders")
      .select("id, business_name, phone, delivery_method, delivery_time_slot, delivery_address")
      .eq("bakery_slug", bakery.slug)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false });
    if (orderError) {
      dbError = "خواندن سفارش‌های هفتگی عمده انجام نشد؛ دوباره تلاش کنید.";
    } else {
      orders = new Map((orderRows ?? []).map((row: any) => [String(row.id), {
        id: String(row.id),
        business_name: String(row.business_name ?? ""),
        phone: String(row.phone ?? ""),
        delivery_method: row.delivery_method === "courier" ? "courier" : "pickup",
        delivery_time_slot: String(row.delivery_time_slot ?? ""),
        delivery_address: row.delivery_address ? String(row.delivery_address) : null
      }]));
      const ids = [...orders.keys()];
      if (ids.length > 0) {
        const { data: draftRows, error: draftError } = await supabase
          .from("b2b_weekly_order_drafts")
          .select("id, weekly_order_id, delivery_date, weekday, status, items, total, expires_at")
          .in("weekly_order_id", ids)
          .gte("delivery_date", today)
          .lte("delivery_date", until)
          .order("delivery_date", { ascending: true })
          .order("id", { ascending: true });
        if (draftError) {
          dbError = "خواندن برنامهٔ هفتهٔ آینده انجام نشد؛ دوباره تلاش کنید.";
        } else {
          drafts = ((draftRows ?? []) as any[]).map((row) => ({
            id: String(row.id),
            weekly_order_id: String(row.weekly_order_id ?? ""),
            delivery_date: String(row.delivery_date ?? ""),
            weekday: Number(row.weekday) || 0,
            status: String(row.status ?? "pending"),
            items: row.items,
            total: Number(row.total) || 0,
            expires_at: String(row.expires_at ?? "")
          }));
        }
      }
    }
  }

  const byDate = new Map<string, DraftRow[]>();
  for (const draft of drafts) {
    if (!byDate.has(draft.delivery_date)) byDate.set(draft.delivery_date, []);
    byDate.get(draft.delivery_date)!.push(draft);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">پنل نانوایی</p>
          <h2 className="mt-1 text-2xl font-extrabold">برنامهٔ هفتهٔ آینده</h2>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-tart-muted">
            سفارش‌های هفتگی ثابت خریداران عمدهٔ {bakery.name} از امروز تا هفت روز آینده؛ برای هر روز، خریدار، اقلام و
            وضعیت تأیید یا رد آن نمایش داده می‌شود.
          </p>
        </div>
        <Link
          href="/bakery"
          className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
        >
          بازگشت به پنل نانوایی
        </Link>
      </div>

      {dbError && (
        <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/8 p-4 text-sm leading-7 text-tart-red-dark">
          {dbError}
        </p>
      )}

      {!dbError && byDate.size === 0 && (
        <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white p-8 text-center text-sm leading-7 text-tart-muted">
          برای هفتهٔ آینده سفارش هفتگی عمده‌ای ثبت نشده است؛ پس از فعال‌کردن سفارش توسط خریداران تأییدشده، برنامه در
          همین‌جا نمایش داده می‌شود.
        </p>
      )}

      {!dbError && [...byDate.entries()].map(([date, rows]) => (
        <section key={date} className="space-y-3" aria-labelledby={`bakery-day-${date}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 id={`bakery-day-${date}`} className="text-base font-extrabold">
              {formatJalali(`${date}T12:00:00+03:30`, true)}
              <span className="mr-2 text-xs font-bold text-tart-muted">
                {SUBSCRIPTION_WEEKDAYS[rows[0]?.weekday ?? 0] ?? ""}
              </span>
            </h3>
            <span className="text-xs text-tart-muted">{faNumber(rows.length)} سفارش هفتگی</span>
          </div>

          <ul className="space-y-3">
            {rows.map((draft) => {
              const order = orders.get(draft.weekly_order_id);
              if (!order) return null;
              const items = parseB2BWeeklyDraftItems(draft.items);
              const storedStatus = draft.status as B2BWeeklyDraftStatus;
              const status = effectiveB2BWeeklyDraftStatus(storedStatus, draft.expires_at);
              return (
                <li key={draft.id} className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold">{order.business_name || "خریدار عمده"}</h4>
                      <p className="mt-1 text-xs leading-6 text-tart-muted">
                        {order.delivery_time_slot} · {order.delivery_method === "pickup" ? "تحویل حضوری" : "ارسال با پیک"}
                      </p>
                      {order.delivery_method === "courier" && order.delivery_address && (
                        <p className="mt-1 text-[11px] leading-6 text-tart-muted">{order.delivery_address}</p>
                      )}
                    </div>
                    <span className={`shrink-0 rounded-full px-3 py-1 text-[10px] font-bold ${B2B_WEEKLY_DRAFT_STATUS_CLASSES[status]}`}>
                      {B2B_WEEKLY_DRAFT_STATUS_LABELS[status]}
                    </span>
                  </div>

                  <ul className="mt-3 space-y-1.5 border-t border-tart-charcoal/8 pt-3 text-sm">
                    {items.map((item) => (
                      <li key={item.name} className="flex justify-between gap-3">
                        <span>{item.name} <span className="mr-2 font-nums text-xs text-tart-muted">× {faNumber(item.qty)}</span></span>
                        <span className="font-nums text-xs text-tart-muted">{formatToman(item.wholesalePrice * item.qty, false)}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-tart-charcoal/8 pt-3 text-xs">
                    <strong className="font-nums text-tart-red-dark">{formatToman(draft.total, false)}</strong>
                    {order.phone && (
                      <a href={bakeryPhoneHref(order.phone)} className="font-bold text-tart-red-dark hover:underline">
                        {formatBakeryPhone(order.phone)}
                      </a>
                    )}
                  </div>
                  {status === "pending" && (
                    <p className="mt-2 text-[11px] leading-6 text-tart-muted">
                      در انتظار تأیید یا رد خریدار تا {formatJalali(draft.expires_at, true)}
                    </p>
                  )}
                  {status === "confirmed" && (
                    <p className="mt-2 text-[11px] leading-6 text-tart-green">
                      تأییدشده — برای آماده‌سازی و تحویل این روز برنامه‌ریزی کنید.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
