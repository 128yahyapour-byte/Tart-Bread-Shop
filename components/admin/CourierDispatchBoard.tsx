"use client";

import { useCallback, useEffect, useState } from "react";
import { showAdminToast } from "@/components/admin/AdminToast";
import { AdminKpiCardsSkeleton } from "@/components/admin/AdminSkeleton";
import { faNumber } from "@/lib/money";
import { formatJalali } from "@/lib/jalali";
import type { CourierBoardData } from "@/lib/courier-board";

const statusTone: Record<string, string> = {
  ready: "bg-tart-gold/15 text-tart-brown",
  out_for_delivery: "bg-tart-red/10 text-tart-red-dark",
  baking: "bg-tart-gold/10 text-tart-brown",
  confirmed: "bg-tart-charcoal/6 text-tart-ink"
};

/** میز فرمان زندهٔ پیک‌ها: بار کاری هر پیک، سفارش‌های بدون پیک و سپردن/پس‌گرفتن سریع */
export default function CourierDispatchBoard({ initialBoard }: { initialBoard: CourierBoardData }) {
  const [board, setBoard] = useState(initialBoard);
  const [busyOrder, setBusyOrder] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await fetch("/api/admin/couriers/board", { cache: "no-store" });
      const result = await response.json();
      if (response.ok && result.ok && result.board) setBoard(result.board as CourierBoardData);
    } catch {
      /* تازه‌سازی خودکار نباید دادهٔ فعلی را پاک کند */
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => void refresh(true), 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function assign(orderId: string, courierId: string | null) {
    if (busyOrder) return;
    setBusyOrder(orderId);
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/courier`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ courierId })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "سپردن پیک انجام نشد.");
        return;
      }
      showAdminToast("ok", result.message ?? "سفارش به پیک سپرده شد.");
      await refresh(true);
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusyOrder(null);
    }
  }

  const activeCouriers = board.couriers.filter((courier) => courier.isActive);
  const inactiveCouriers = board.couriers.filter((courier) => !courier.isActive);

  return (
    <section aria-labelledby="courier-board-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="courier-board-title" className="text-lg font-extrabold">میز فرمان زندهٔ پیک‌ها</h2>
          <p className="mt-1 text-xs leading-6 text-tart-muted">
            بار کاری امروز هر پیک، سفارش‌های عقب‌افتاده و آماده‌های بدون پیک؛ صفحه هر دقیقه خودش تازه می‌شود.
          </p>
        </div>
        <span className="rounded-full border border-tart-charcoal/10 bg-white px-3 py-1.5 text-[11px] font-bold text-tart-muted">
          {formatJalali(`${board.date}T12:00:00+03:30`, true)} · به‌روزرسانی {formatJalali(board.generatedAt, true).split("،").pop()}
        </span>
      </div>

      {loading && !board ? (
        <AdminKpiCardsSkeleton count={4} columns="sm:grid-cols-2 xl:grid-cols-4" />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: "پیک‌های فعال", value: board.summary.activeCouriers, tone: "text-tart-charcoal" },
            { label: "سفارش باز امروز", value: board.summary.openOrders, tone: "text-tart-red-dark" },
            { label: "آمادهٔ بدون پیک", value: board.summary.unassignedCount, tone: "text-tart-brown" },
            { label: "عقب‌افتاده", value: board.summary.overdueCount, tone: "text-tart-red" }
          ].map((card) => (
            <div key={card.label} className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
              <p className="text-xs font-semibold text-tart-muted">{card.label}</p>
              <strong className={`mt-1 block font-nums text-2xl font-extrabold ${card.tone}`}>{faNumber(card.value)}</strong>
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-3">
          <h3 className="text-sm font-extrabold">بار پیک‌ها</h3>
          {activeCouriers.length === 0 && inactiveCouriers.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white/70 px-4 py-8 text-center text-sm text-tart-muted">
              هنوز پیکی ثبت نشده است؛ از بخش پایین پیک تازه بسازید.
            </p>
          ) : (
            <div className="space-y-3">
              {activeCouriers.map((courier) => (
                <article key={courier.id} className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-tart-charcoal">
                        {courier.fullName}
                        {courier.vehicle ? <span className="mr-2 text-[11px] font-normal text-tart-muted">{courier.vehicle}</span> : null}
                      </p>
                      <p className="mt-1 text-[11px] text-tart-muted">
                        شیفت {courier.shiftLabel} · {courier.workDaysLabel}
                        {courier.zoneNames.length > 0 ? ` · محدوده: ${courier.zoneNames.join("، ")}` : " · همهٔ محدوده‌ها"}
                      </p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${courier.eligible ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
                      {courier.statusLabel}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                    <div className="rounded-xl bg-tart-cream px-2 py-2">
                      <span className="block text-[10px] text-tart-muted">سفارش باز</span>
                      <strong className="font-nums text-base">{faNumber(courier.activeCount)}</strong>
                    </div>
                    <div className="rounded-xl bg-tart-cream px-2 py-2">
                      <span className="block text-[10px] text-tart-muted">در مسیر</span>
                      <strong className="font-nums text-base">{faNumber(courier.outForDeliveryCount)}</strong>
                    </div>
                    <div className="rounded-xl bg-tart-cream px-2 py-2">
                      <span className="block text-[10px] text-tart-muted">عقب‌افتاده</span>
                      <strong className={`font-nums text-base ${courier.overdueCount > 0 ? "text-tart-red-dark" : ""}`}>{faNumber(courier.overdueCount)}</strong>
                    </div>
                    <div className="rounded-xl bg-tart-cream px-2 py-2">
                      <span className="block text-[10px] text-tart-muted">ظرفیت</span>
                      <strong className="font-nums text-base">{faNumber(courier.activeCount)}/{faNumber(courier.maxConcurrent)}</strong>
                    </div>
                  </div>
                  {!courier.eligible && courier.reason && (
                    <p className="mt-2 rounded-xl bg-tart-red/5 px-3 py-2 text-[11px] leading-5 text-tart-red-dark">{courier.reason}</p>
                  )}
                  <p className="mt-2 text-[11px] text-tart-muted">
                    بازهٔ بعدی: {courier.nextSlot ?? "—"} · آخرین فعالیت: {courier.lastActivity ? formatJalali(courier.lastActivity, true) : "—"}
                  </p>
                  {courier.activeOrders.length > 0 && (
                    <ul className="mt-3 space-y-1.5 border-t border-tart-charcoal/6 pt-3">
                      {courier.activeOrders.map((order) => (
                        <li key={order.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-tart-cream/50 px-3 py-2 text-xs">
                          <span className="flex flex-wrap items-center gap-2">
                            <strong dir="ltr" className="font-latin">{order.orderNumber}</strong>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${statusTone[order.status] ?? "bg-tart-charcoal/6"}`}>{order.statusLabel}</span>
                            {order.overdue && <span className="rounded-full bg-tart-red/10 px-2 py-0.5 text-[10px] font-bold text-tart-red-dark">عقب‌افتاده</span>}
                            <span className="text-[10px] text-tart-muted">{order.slot ?? "بدون بازه"}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => void assign(order.id, null)}
                            disabled={busyOrder === order.id}
                            className="min-h-9 rounded-full border border-tart-red/20 px-3 py-1.5 text-[10px] font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:opacity-50"
                          >
                            {busyOrder === order.id ? "…" : "پس‌گرفتن"}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </article>
              ))}
              {inactiveCouriers.map((courier) => (
                <p key={courier.id} className="rounded-xl border border-dashed border-tart-charcoal/12 bg-white/60 px-4 py-3 text-[11px] text-tart-muted">
                  {courier.fullName} — غیرفعال
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold">سفارش‌های آمادهٔ بدون پیک</h3>
            <span className="rounded-full bg-tart-gold/15 px-2.5 py-1 text-[10px] font-bold text-tart-brown">{faNumber(board.unassigned.length)} سفارش</span>
          </div>
          {board.unassigned.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white/70 px-4 py-8 text-center text-sm leading-6 text-tart-muted">
              سفارش آمادهٔ بدون پیکی برای امروز و روزهای عقب‌افتاده نیست.
            </p>
          ) : (
            <div className="space-y-2">
              {board.unassigned.map((order) => {
                const chosen = selected[order.id] ?? "";
                const eligibleCouriers = activeCouriers.filter((courier) => courier.eligible);
                return (
                  <article key={order.id} className={`rounded-2xl border bg-white p-3.5 shadow-[0_4px_24px_rgba(26,26,26,.05)] ${order.overdue ? "border-tart-red/35" : "border-tart-charcoal/8"}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong dir="ltr" className="font-latin text-sm font-extrabold">{order.orderNumber}</strong>
                      <div className="flex flex-wrap gap-1.5">
                        {order.overdue && <span className="rounded-full bg-tart-red/10 px-2.5 py-1 text-[10px] font-bold text-tart-red-dark">عقب‌افتاده</span>}
                        <span className="rounded-full bg-tart-gold/15 px-2.5 py-1 text-[10px] font-bold text-tart-brown">{order.paymentLabel}</span>
                      </div>
                    </div>
                    <p className="mt-2 text-xs font-bold">{order.customerName}</p>
                    <p className="mt-1 text-[11px] leading-5 text-tart-muted">
                      {order.slot ?? "بدون بازه"}{order.zoneName ? ` · ${order.zoneName}` : ""} · {order.address || "نشانی ثبت نشده"}
                    </p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <select
                        value={chosen}
                        onChange={(event) => setSelected((current) => ({ ...current, [order.id]: event.target.value }))}
                        aria-label={`انتخاب پیک برای سفارش ${order.orderNumber}`}
                        className="min-h-10 flex-1 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-xs"
                      >
                        <option value="">انتخاب پیک…</option>
                        {eligibleCouriers.map((courier) => (
                          <option key={courier.id} value={courier.id}>{courier.fullName} ({courier.activeCount}/{courier.maxConcurrent})</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void assign(order.id, chosen)}
                        disabled={!chosen || busyOrder === order.id}
                        className="min-h-10 rounded-full bg-tart-red px-4 py-2 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {busyOrder === order.id ? "در حال سپردن…" : "سپردن به پیک"}
                      </button>
                    </div>
                    {eligibleCouriers.length === 0 && (
                      <p className="mt-2 text-[10px] leading-5 text-tart-red-dark">پیک آماده‌ای در شیفت و ظرفیت آزاد نیست.</p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
