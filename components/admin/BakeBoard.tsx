"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { faNumber } from "@/lib/money";
import { showAdminToast, showUndoToast } from "@/components/admin/AdminToast";
import { requestOrderStatusUndo } from "@/components/admin/AdminUndo";
import { useLiveData } from "@/components/admin/AdminLive";
import PhoneActions from "@/components/admin/PhoneActions";
import type { BakeBoardColumn, BakeBoardData, BakeBoardOrder } from "@/lib/bake-board";

const FOCUS_STORAGE_KEY = "tart-bake-focus";

const statusChipClass: Record<string, string> = {
  confirmed: "bg-tart-gold/15 text-tart-brown",
  baking: "bg-tart-red/10 text-tart-red-dark",
  ready: "bg-tart-gold/15 text-tart-brown",
  out_for_delivery: "bg-tart-red/10 text-tart-red-dark"
};

/**
 * تختهٔ زندهٔ آشپزخانه: هر دقیقه خودش تازه می‌شود و دکمهٔ هر سفارش وضعیت بعدی
 * را ثبت می‌کند. حالت تمرکز (ذخیره در localStorage) پوستهٔ پنل را کنار می‌زند،
 * ستون‌ها را تمام‌عرض می‌کند و شمارهٔ سفارش، نام مشتری و اقلام را درشت‌تر و
 * پرکنتراست‌تر نشان می‌دهد؛ خروج با Esc.
 */
export default function BakeBoard({ initialBoard }: { initialBoard: BakeBoardData }) {
  const [board, setBoard] = useLiveData(initialBoard);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [focus, setFocus] = useState(false);

  const applyFocus = useCallback((value: boolean) => {
    setFocus(value);
    if (typeof document !== "undefined") {
      if (value) document.documentElement.setAttribute("data-bake-focus", "true");
      else document.documentElement.removeAttribute("data-bake-focus");
    }
    try {
      localStorage.setItem(FOCUS_STORAGE_KEY, value ? "1" : "0");
    } catch {
      /* حافظهٔ مرورگر در دسترس نیست؛ حالت فقط همین نشست را می‌گیرد. */
    }
  }, []);

  useEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(FOCUS_STORAGE_KEY) === "1";
    } catch {
      saved = false;
    }
    if (saved) applyFocus(true);
    return () => {
      document.documentElement.removeAttribute("data-bake-focus");
    };
  }, [applyFocus]);

  useEffect(() => {
    if (!focus) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") applyFocus(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [focus, applyFocus]);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/bake-board", { cache: "no-store" });
      const result = await response.json();
      if (response.ok && result.ok && result.board) setBoard(result.board as BakeBoardData);
    } catch {
      // خطای تازه‌سازی خودکار نباید تختهٔ فعلی را پاک کند؛ دقیقهٔ بعد دوباره تلاش می‌شود.
    }
  }, [setBoard]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void refresh();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function advance(order: BakeBoardOrder) {
    const next = order.next;
    if (!next || busyOrderId) return;
    setBusyOrderId(order.id);
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(order.id)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next.status, note: "" })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "تغییر وضعیت انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      showUndoToast(result.message ?? "وضعیت سفارش تغییر کرد.", async () => {
        const undone = await requestOrderStatusUndo({
          orderId: order.id,
          orderNumber: order.orderNumber,
          currentStatus: next.status,
          previousStatus: order.status
        });
        if (undone) await refresh();
      });
      await refresh();
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusyOrderId(null);
    }
  }

  function renderOrders(orders: BakeBoardOrder[]) {
    return orders.map((order) => (
      <article
        key={order.id}
        className={`rounded-xl border bg-white shadow-[0_4px_16px_rgba(26,26,26,.04)] ${
          focus ? "border-2 border-tart-charcoal/25 p-4" : "border-tart-charcoal/6 p-3"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <strong
            dir="ltr"
            className={`font-latin font-nums font-extrabold ${
              focus ? "text-2xl text-black" : "text-xs"
            }`}
          >
            {order.orderNumber}
          </strong>
          <span
            className={`rounded-full font-bold ${focus ? "px-3 py-1 text-xs" : "px-2.5 py-0.5 text-[10px]"} ${
              statusChipClass[order.status] ?? "bg-tart-gold/15 text-tart-brown"
            }`}
          >
            {order.statusLabel}
          </span>
        </div>
        {order.items.some((item) => item.lowQuality) && (
          <Link
            href={`/admin/quality?date=${encodeURIComponent(board.date)}`}
            className="mt-2 inline-flex items-center rounded-full bg-tart-red px-2.5 py-0.5 text-[10px] font-bold text-white transition hover:bg-tart-red-dark"
          >
            کیفیت پایین
          </Link>
        )}
        <p className={`mt-2 font-bold ${focus ? "text-lg text-black" : "text-xs"}`}>{order.customerName}</p>
        {order.customerPhone && (
          <span className={focus ? "mt-1 block" : "mt-1 inline-block scale-90 origin-right"}>
            <PhoneActions phone={order.customerPhone} name={order.customerName} compact={!focus} />
          </span>
        )}
        <p className={`mt-1 text-tart-muted ${focus ? "text-sm" : "text-[10px]"}`}>
          بازهٔ {order.slotLabel}{order.slotTime ? ` · ${order.slotTime}` : ""}
        </p>
        {order.method === "courier" && (
          <p className={`mt-2 leading-5 ${focus ? "text-sm" : "text-[11px]"}`}>
            <span className="rounded-full bg-tart-gold/15 px-2 py-0.5 text-[10px] font-bold text-tart-brown">پیک</span>
            {order.address && <span className="mr-2 text-tart-muted">{order.address}</span>}
          </p>
        )}
        <ul className={`mt-2 space-y-1 border-t border-tart-charcoal/6 pt-2 ${focus ? "text-base text-black" : "text-xs"}`}>
          {order.items.map((item, index) => (
            <li key={`${order.id}-${item.name}-${index}`} className="flex items-start justify-between gap-2">
              <span>
                {item.name}
                {item.notes && <span className="block text-[10px] text-tart-muted">{item.notes}</span>}
              </span>
              <span className="font-nums font-bold">× {faNumber(item.quantity)}</span>
            </li>
          ))}
          {order.items.length === 0 && <li className="text-[11px] text-tart-muted">اقلام سفارش ثبت نشده است.</li>}
        </ul>
        {order.deliveryNotes && (
          <p className={`mt-2 rounded-lg bg-tart-cream px-2.5 py-2 leading-5 text-tart-muted ${focus ? "text-sm" : "text-[11px]"}`}>
            یادداشت تحویل: {order.deliveryNotes}
          </p>
        )}
        {order.next && (
          <button
            type="button"
            onClick={() => void advance(order)}
            disabled={busyOrderId !== null}
            className={`mt-3 w-full rounded-full bg-tart-red font-bold text-white transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50 ${
              focus ? "min-h-14 px-5 py-3 text-base" : "px-4 py-2.5 text-xs"
            }`}
          >
            {busyOrderId === order.id ? "در حال ثبت…" : order.next.label}
          </button>
        )}
      </article>
    ));
  }

  function renderColumn(column: BakeBoardColumn) {
    return (
      <section
        key={column.slot ?? "other"}
        aria-label={`بازهٔ ${column.label}`}
        className={focus ? "min-w-[320px] shrink-0 md:min-w-0" : "min-w-[280px] shrink-0 md:min-w-0"}
      >
        <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-tart-cream px-3 py-2">
          <div>
            <strong className={`block font-extrabold ${focus ? "text-lg" : "text-sm"}`}>{column.label}</strong>
            {column.time && <span className="font-nums text-[11px] text-tart-muted">{column.time}</span>}
          </div>
          <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-tart-muted">
            {faNumber(column.count)} سفارش
          </span>
        </div>

        <div className={focus ? "space-y-4" : "space-y-3"}>
          {column.pickup.length > 0 && (
            <div className="space-y-2">
              <h3 className={`font-bold text-tart-muted ${focus ? "text-sm" : "text-[11px]"}`}>تحویل حضوری</h3>
              {renderOrders(column.pickup)}
            </div>
          )}
          {column.courier.length > 0 && (
            <div className="space-y-2">
              <h3 className={`font-bold text-tart-muted ${focus ? "text-sm" : "text-[11px]"}`}>ارسال با پیک</h3>
              {renderOrders(column.courier)}
            </div>
          )}
          {column.count === 0 && (
            <p className="rounded-xl border border-dashed border-tart-charcoal/15 bg-tart-cream/50 px-3 py-8 text-center text-xs leading-6 text-tart-muted">
              سفارشی برای این بازه نیست.
            </p>
          )}
        </div>
      </section>
    );
  }

  return (
    <div className={focus ? "space-y-5 rounded-2xl bg-tart-cream p-4 sm:p-6" : "space-y-4"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className={`text-tart-muted ${focus ? "text-sm font-bold" : "text-[11px]"}`}>
          به‌روزرسانی خودکار هر دقیقه · {faNumber(board.total)} سفارش در جریان
          {focus ? " · حالت تمرکز آشپزخانه (Esc برای خروج)" : ""}
        </p>
        <button
          type="button"
          onClick={() => applyFocus(!focus)}
          aria-pressed={focus}
          className={`inline-flex min-h-12 items-center gap-2 rounded-full border px-4 text-xs font-extrabold transition ${
            focus
              ? "border-tart-charcoal bg-tart-charcoal text-white hover:bg-tart-red"
              : "border-tart-charcoal/12 bg-white text-tart-charcoal hover:border-tart-red/40 hover:text-tart-red"
          }`}
        >
          {focus ? "خروج از حالت تمرکز (Esc)" : "حالت تمرکز آشپزخانه"}
        </button>
      </div>

      <div
        className={
          focus
            ? "flex gap-5 overflow-x-auto pb-2 lg:grid lg:grid-cols-3 lg:overflow-visible"
            : "flex gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-3 md:overflow-visible"
        }
      >
        {board.columns.map((column) => renderColumn(column))}
      </div>
    </div>
  );
}
