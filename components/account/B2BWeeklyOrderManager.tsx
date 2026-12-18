"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { faNumber, formatToman } from "@/lib/money";
import {
  B2B_WEEKLY_DRAFT_STATUS_CLASSES,
  B2B_WEEKLY_DRAFT_STATUS_LABELS,
  B2B_WEEKLY_STATUS_LABELS,
  b2bWeeklyDateLabel,
  b2bWeeklyDeadlineLabel,
  b2bWeeklyItemsTotal,
  type ApprovedB2BBuyer,
  type B2BWeeklyBakeryOption,
  type B2BWeeklyDraftData,
  type B2BWeeklyOrderData
} from "@/lib/b2b-weekly-shared";

type Notice = { type: "ok" | "err"; text: string };

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";
const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";
const chipBase = "rounded-full border px-3.5 py-2 text-xs font-bold transition";

function stockChip(product: B2BWeeklyBakeryOption["products"][number]): { label: string; className: string } {
  if (product.stock <= 0) return { label: "ناموجود", className: "bg-tart-red/10 text-tart-red-dark" };
  if (
    product.wholesaleCapacity > 0 &&
    product.stock <= Math.max(1, Math.ceil(product.wholesaleCapacity * 0.2))
  ) {
    return { label: "کم", className: "bg-tart-gold/15 text-tart-brown" };
  }
  return { label: "موجود", className: "bg-tart-green/10 text-tart-green" };
}

function maxProductQty(product: B2BWeeklyBakeryOption["products"][number]): number {
  if (product.stock <= 0) return 0;
  if (product.wholesaleCapacity > 0) return Math.min(product.stock, product.wholesaleCapacity);
  return product.stock;
}

export default function B2BWeeklyOrderManager({
  buyer,
  bakeries,
  weeklyOrder,
  drafts,
  slots,
  weekdays
}: {
  buyer: ApprovedB2BBuyer;
  bakeries: B2BWeeklyBakeryOption[];
  weeklyOrder: B2BWeeklyOrderData | null;
  drafts: B2BWeeklyDraftData[];
  today: string;
  slots: readonly string[];
  weekdays: readonly string[];
}) {
  const router = useRouter();
  const [bakerySlug, setBakerySlug] = useState(bakeries[0]?.slug ?? "");
  const [selectedDays, setSelectedDays] = useState<number[]>([]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [deliveryMethod, setDeliveryMethod] = useState<"pickup" | "courier">("pickup");
  const [deliverySlot, setDeliverySlot] = useState<string>(slots[0] ?? "");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [draftBusy, setDraftBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const selectedBakery = useMemo(
    () => bakeries.find((bakery) => bakery.slug === bakerySlug) ?? null,
    [bakeries, bakerySlug]
  );

  const selectedItems = useMemo(() => {
    if (!selectedBakery) return [];
    return selectedBakery.products.flatMap((product) => {
      const qty = quantities[product.name] ?? 0;
      return qty > 0 ? [{ ...product, qty }] : [];
    });
  }, [selectedBakery, quantities]);

  const weeklyTotal = selectedItems.reduce((sum, item) => sum + item.wholesalePrice * item.qty, 0);

  if (weeklyOrder) {
    const isPaused = weeklyOrder.status === "paused";
    const itemsTotal = b2bWeeklyItemsTotal(weeklyOrder.items);
    const daysLabel = weeklyOrder.weekdays
      .map((day) => weekdays[day] ?? "—")
      .join("، ");

    async function runAction(action: "pause" | "resume" | "cancel") {
      if (!weeklyOrder || actionBusy) return;
      if (
        action === "cancel" &&
        !window.confirm("سفارش هفتگی عمده لغو شود؟ پیش‌نویس‌های تأییدنشده هم لغو می‌شوند و برای ادامه باید سفارش تازه بسازید.")
      ) {
        return;
      }
      setActionBusy(action);
      setNotice(null);
      try {
        const response = await fetch(`/api/account/b2b/weekly/${encodeURIComponent(weeklyOrder.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action })
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message ?? "انجام این کار ممکن نشد.");
        setNotice({ type: "ok", text: result.message });
        router.refresh();
      } catch (error) {
        setNotice({ type: "err", text: error instanceof Error ? error.message : "انجام این کار ممکن نشد." });
      } finally {
        setActionBusy(null);
      }
    }

    async function resolveDraft(draft: B2BWeeklyDraftData, action: "confirm" | "reject") {
      if (draftBusy) return;
      if (
        action === "reject" &&
        !window.confirm("پیش‌نویس این روز رد شود؟ سفارش این روز ساخته نمی‌شود.")
      ) {
        return;
      }
      setDraftBusy(draft.id);
      setNotice(null);
      try {
        const response = await fetch(`/api/account/b2b/weekly/drafts/${encodeURIComponent(draft.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action })
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message ?? "انجام این کار ممکن نشد.");
        setNotice({ type: "ok", text: result.message });
        router.refresh();
      } catch (error) {
        setNotice({ type: "err", text: error instanceof Error ? error.message : "انجام این کار ممکن نشد." });
      } finally {
        setDraftBusy(null);
      }
    }

    return (
      <div className="space-y-5">
        {notice && (
          <p
            role={notice.type === "err" ? "alert" : "status"}
            className={`rounded-2xl px-4 py-3 text-sm leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
          >
            {notice.text}
          </p>
        )}

        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="b2b-weekly-current-title">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-tart-red-dark">سفارش هفتگی من</p>
              <h3 id="b2b-weekly-current-title" className="mt-1 text-lg font-extrabold">{weeklyOrder.bakeryName}</h3>
              <p className="mt-1 text-xs text-tart-muted">{weeklyOrder.businessName} · {buyer.contactName}</p>
            </div>
            <span
              className={`rounded-full px-4 py-2 text-xs font-bold ${
                isPaused ? "bg-tart-gold/15 text-tart-brown" : "bg-tart-green/10 text-tart-green"
              }`}
            >
              {B2B_WEEKLY_STATUS_LABELS[weeklyOrder.status]}
            </span>
          </div>

          <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">روزهای هفته</dt>
              <dd className="mt-1 font-bold leading-6">{daysLabel || "—"}</dd>
            </div>
            <div className="rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">بازهٔ تحویل</dt>
              <dd className="mt-1 font-bold">{weeklyOrder.deliveryTimeSlot}</dd>
            </div>
            <div className="rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">روش تحویل</dt>
              <dd className="mt-1 font-bold">{weeklyOrder.deliveryMethod === "pickup" ? "تحویل حضوری از نانوایی" : "ارسال با پیک"}</dd>
              {weeklyOrder.deliveryAddress && (
                <dd className="mt-1 text-[11px] leading-6 text-tart-muted">{weeklyOrder.deliveryAddress}</dd>
              )}
            </div>
            <div className="rounded-xl bg-tart-cream p-3">
              <dt className="text-tart-muted">جمع هفتگی</dt>
              <dd className="mt-1 font-nums font-bold text-tart-red-dark">{formatToman(itemsTotal, false)}</dd>
              <dd className="mt-1 text-[11px] text-tart-muted">مبلغ هر سفارش روز</dd>
            </div>
          </dl>

          <div className="mt-4 border-t border-tart-charcoal/8 pt-4">
            <h4 className="mb-2 text-sm font-extrabold">سبد ثابت هفتگی</h4>
            <ul className="space-y-1.5 text-sm">
              {weeklyOrder.items.map((item) => (
                <li key={item.productName} className="flex justify-between gap-3">
                  <span>{item.productName} <span className="mr-2 font-nums text-xs text-tart-muted">× {faNumber(item.qty)}</span></span>
                  <span className="font-nums text-xs">{formatToman(item.wholesalePrice * item.qty, false)}</span>
                </li>
              ))}
            </ul>
          </div>

          {isPaused && (
            <p className="mt-4 rounded-xl bg-tart-gold/12 px-4 py-3 text-xs leading-6 text-tart-brown">
              سفارش هفتگی عمده موقتاً متوقف است؛ تا وقتی «ادامه» را بزنید پیش‌نویس تازه‌ای ساخته نمی‌شود.
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-tart-charcoal/8 pt-4">
            {isPaused ? (
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => void runAction("resume")}
                className="min-h-10 rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
              >
                {actionBusy === "resume" ? "در حال ادامه…" : "ادامه"}
              </button>
            ) : (
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => void runAction("pause")}
                className="min-h-10 rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
              >
                {actionBusy === "pause" ? "در حال توقف…" : "موقتاً متوقف کن"}
              </button>
            )}
            <button
              type="button"
              disabled={actionBusy !== null}
              onClick={() => void runAction("cancel")}
              className="min-h-10 rounded-full bg-tart-red px-5 py-2 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
            >
              {actionBusy === "cancel" ? "در حال لغو…" : "لغو سفارش هفتگی"}
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="b2b-weekly-drafts-title">
          <div className="mb-4">
            <p className="text-xs font-bold text-tart-red-dark">پیش‌نویس‌های روزها</p>
            <h3 id="b2b-weekly-drafts-title" className="mt-1 text-lg font-extrabold">پیش‌نویس‌های پیش‌رو</h3>
            <p className="mt-1 text-xs leading-6 text-tart-muted">
              برای هر روز انتخابی یک پیش‌نویس ساخته می‌شود؛ پیش از مهلت مشخص‌شده آن را تأیید یا رد کنید.
              نانوایی برنامهٔ هفتهٔ آینده را می‌بیند و هنگام تأیید، موجودی و ظرفیت روی سرور بررسی می‌شود.
            </p>
          </div>

          {drafts.length === 0 ? (
            <p className="rounded-xl border border-dashed border-tart-charcoal/15 bg-tart-cream/50 p-6 text-center text-sm leading-7 text-tart-muted">
              {isPaused
                ? "سفارش هفتگی موقتاً متوقف است؛ پس از «ادامه» پیش‌نویس روزهای آینده ساخته می‌شود."
                : "هنوز پیش‌نویسی برای روزهای پیش‌رو ساخته نشده است؛ در روز انتخاب‌شده پیش‌نویس همین‌جا ظاهر می‌شود."}
            </p>
          ) : (
            <ul className="space-y-3">
              {drafts.map((draft) => {
                const chipClass = B2B_WEEKLY_DRAFT_STATUS_CLASSES[draft.status];
                const pending = draft.status === "pending";
                const expired = draft.status === "expired";
                return (
                  <li key={draft.id} className="rounded-xl border border-tart-charcoal/8 bg-tart-cream/40 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <strong className="block text-sm">{b2bWeeklyDateLabel(draft.deliveryDate)}</strong>
                        <span className="text-xs text-tart-muted">{weekdays[draft.weekday] ?? "—"}</span>
                      </div>
                      <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${chipClass}`}>
                        {B2B_WEEKLY_DRAFT_STATUS_LABELS[draft.status]}
                      </span>
                    </div>

                    <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tart-muted">
                      {draft.items.map((item) => (
                        <li key={item.name}>
                          {item.name} × {faNumber(item.qty)}
                        </li>
                      ))}
                    </ul>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <strong className="font-nums text-tart-red-dark">{formatToman(draft.total, false)}</strong>
                      {pending && (
                        <span className="text-[11px] text-tart-muted">
                          مهلت تأیید یا رد: {b2bWeeklyDeadlineLabel(draft.expiresAt)}
                        </span>
                      )}
                    </div>

                    {pending && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={draftBusy !== null}
                          onClick={() => void resolveDraft(draft, "confirm")}
                          className="min-h-10 rounded-full bg-tart-red px-5 py-2 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
                        >
                          {draftBusy === draft.id ? "در حال ثبت…" : "تأیید سفارش این روز"}
                        </button>
                        <button
                          type="button"
                          disabled={draftBusy !== null}
                          onClick={() => void resolveDraft(draft, "reject")}
                          className="min-h-10 rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
                        >
                          رد کردن
                        </button>
                      </div>
                    )}
                    {expired && (
                      <p className="mt-2 text-[11px] leading-6 text-tart-muted">
                        مهلت این پیش‌نویس گذشته است؛ سفارش این روز ساخته نمی‌شود.
                      </p>
                    )}
                    {draft.status === "confirmed" && (
                      <p className="mt-2 text-[11px] leading-6 text-tart-green">
                        تأییدشده — نانوایی این روز را در برنامهٔ هفتهٔ آینده می‌بیند.
                      </p>
                    )}
                    {draft.status === "pending" && draft.reminderSentAt && (
                      <p className="mt-2 text-[11px] text-tart-muted">پیامک یادآوری برای این روز فرستاده شده است.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    );
  }

  function toggleDay(day: number) {
    setSelectedDays((current) =>
      current.includes(day) ? current.filter((entry) => entry !== day) : [...current, day].sort((a, b) => a - b)
    );
    setNotice(null);
  }

  function changeQty(product: B2BWeeklyBakeryOption["products"][number], direction: 1 | -1) {
    setQuantities((current) => {
      const currentQty = current[product.name] ?? 0;
      const limit = maxProductQty(product);
      const next = Math.max(0, Math.min(currentQty + direction, limit));
      const copy = { ...current };
      if (next === 0) delete copy[product.name];
      else copy[product.name] = next;
      return copy;
    });
    setNotice(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (!selectedBakery) {
      setNotice({ type: "err", text: "نانوایی را انتخاب کنید." });
      return;
    }
    if (selectedDays.length === 0) {
      setNotice({ type: "err", text: "دست‌کم یک روز هفته را انتخاب کنید." });
      return;
    }
    if (selectedItems.length === 0) {
      setNotice({ type: "err", text: "دست‌کم یک نان و تعداد آن را انتخاب کنید." });
      return;
    }
    if (!deliverySlot) {
      setNotice({ type: "err", text: "بازهٔ تحویل را انتخاب کنید." });
      return;
    }
    if (deliveryMethod === "courier" && address.trim().length < 10) {
      setNotice({ type: "err", text: "نشانی کامل تحویل را وارد کنید." });
      return;
    }

    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/account/b2b/weekly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bakerySlug: selectedBakery.slug,
          weekdays: selectedDays,
          items: selectedItems.map((item) => ({ name: item.name, qty: item.qty })),
          deliveryMethod,
          deliverySlot,
          deliveryAddress: deliveryMethod === "courier" ? address.trim() : ""
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "فعال‌کردن سفارش هفتگی انجام نشد؛ دوباره تلاش کنید.");
      setNotice({ type: "ok", text: result.message ?? "سفارش هفتگی عمده فعال شد." });
      setSelectedDays([]);
      setQuantities({});
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "فعال‌کردن سفارش هفتگی انجام نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-5">
      {notice && (
        <p
          role={notice.type === "err" ? "alert" : "status"}
          className={`rounded-2xl px-4 py-3 text-sm leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
        >
          {notice.text}
        </p>
      )}

      {bakeries.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-tart-cream/50 p-8 text-center text-sm leading-7 text-tart-muted">
          هنوز نانوایی‌ای در فهرست کاشمر ثبت نشده است.
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="min-w-0 space-y-5">
            <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="b2b-weekly-setup-title">
              <h3 id="b2b-weekly-setup-title" className="text-base font-extrabold">نانوایی، روزها و بازهٔ تحویل</h3>
              <p className="mt-1 text-xs leading-6 text-tart-muted">
                یک نانوایی را انتخاب کنید و روزهایی را که هر هفته سفارش ثابت می‌خواهید تیک بزنید.
              </p>

              <label className="mt-4 block">
                <span className={labelClass}>نانوایی</span>
                <select
                  value={bakerySlug}
                  onChange={(event) => {
                    setBakerySlug(event.target.value);
                    setQuantities({});
                    setNotice(null);
                  }}
                  className={inputClass}
                  required
                >
                  {bakeries.map((bakery) => (
                    <option key={bakery.slug} value={bakery.slug}>{bakery.name}</option>
                  ))}
                </select>
              </label>

              <fieldset className="mt-4">
                <legend className={labelClass}>روزهای هفته</legend>
                <div className="flex flex-wrap gap-2">
                  {weekdays.map((label, index) => {
                    const active = selectedDays.includes(index);
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleDay(index)}
                        className={`${chipBase} ${active ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream text-tart-charcoal hover:border-tart-red/40"}`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <label className="mt-4 block">
                <span className={labelClass}>بازهٔ تحویل</span>
                <select value={deliverySlot} onChange={(event) => { setDeliverySlot(event.target.value); setNotice(null); }} className={inputClass} required>
                  {slots.map((slot) => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </select>
              </label>
            </section>

            <section className="space-y-3 rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="b2b-weekly-products-title">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h3 id="b2b-weekly-products-title" className="text-base font-extrabold">سبد ثابت نان</h3>
                  <p className="mt-1 text-xs leading-6 text-tart-muted">تعداد هر نان در هر سفارش روز را انتخاب کنید.</p>
                </div>
                <span className="text-xs text-tart-muted">{faNumber(selectedItems.length)} قلم انتخاب‌شده</span>
              </div>

              {selectedBakery && selectedBakery.products.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {selectedBakery.products.map((product) => {
                    const qty = quantities[product.name] ?? 0;
                    const limit = maxProductQty(product);
                    const chip = stockChip(product);
                    return (
                      <article key={product.name} className={`flex flex-col gap-3 rounded-xl border p-3 transition ${qty > 0 ? "border-tart-red/40 bg-tart-red/5" : "border-tart-charcoal/6 bg-white"}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-extrabold">{product.name}</h4>
                            <p className="mt-1 font-nums text-xs text-tart-red-dark">{formatToman(product.wholesalePrice)}</p>
                          </div>
                          <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${chip.className}`}>{chip.label}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-tart-muted">
                            موجودی {faNumber(product.stock)} · ظرفیت {faNumber(product.wholesaleCapacity)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`کاهش تعداد ${product.name}`}
                              disabled={qty === 0}
                              onClick={() => changeQty(product, -1)}
                              className="grid h-8 w-8 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-base font-bold leading-none transition hover:border-tart-red/40 disabled:opacity-40"
                            >
                              −
                            </button>
                            <span className="min-w-8 text-center font-nums text-sm font-extrabold">{qty > 0 ? faNumber(qty) : "۰"}</span>
                            <button
                              type="button"
                              aria-label={`افزایش تعداد ${product.name}`}
                              disabled={qty >= limit}
                              onClick={() => changeQty(product, 1)}
                              className="grid h-8 w-8 place-items-center rounded-full border border-tart-charcoal/10 bg-white text-base font-bold leading-none transition hover:border-tart-red/40 disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-tart-charcoal/15 bg-tart-cream/50 p-6 text-center text-sm leading-7 text-tart-muted">
                  این نانوایی محصولی برای سفارش عمده ثبت نکرده است.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="b2b-weekly-method-title">
              <h3 id="b2b-weekly-method-title" className="text-base font-extrabold">روش تحویل</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className={`cursor-pointer rounded-2xl border p-4 ${deliveryMethod === "pickup" ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}>
                  <input type="radio" name="b2b-delivery" checked={deliveryMethod === "pickup"} onChange={() => setDeliveryMethod("pickup")} className="sr-only" />
                  <strong className="block text-sm">تحویل حضوری از نانوایی</strong>
                  <small className="text-xs text-tart-muted">در نانوایی انتخابی، در روز و بازهٔ تعیین‌شده</small>
                </label>
                <label className={`cursor-pointer rounded-2xl border p-4 ${deliveryMethod === "courier" ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/10"}`}>
                  <input type="radio" name="b2b-delivery" checked={deliveryMethod === "courier"} onChange={() => setDeliveryMethod("courier")} className="sr-only" />
                  <strong className="block text-sm">ارسال با پیک</strong>
                  <small className="text-xs text-tart-muted">به نشانی کسب‌وکار شما در کاشمر</small>
                </label>
              </div>
              {deliveryMethod === "courier" && (
                <label className="mt-4 block">
                  <span className={labelClass}>نشانی کامل تحویل</span>
                  <textarea
                    rows={3}
                    value={address}
                    onChange={(event) => { setAddress(event.target.value); setNotice(null); }}
                    className={inputClass}
                    required
                  />
                </label>
              )}
            </section>
          </div>

          <aside className="lg:sticky lg:top-24">
            <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="b2b-weekly-summary-title">
              <h3 id="b2b-weekly-summary-title" className="text-base font-extrabold">خلاصهٔ سفارش هفتگی</h3>
              <dl className="mt-3 space-y-2 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-tart-muted">کسب‌وکار</dt>
                  <dd className="font-bold">{buyer.businessName}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-tart-muted">نانوایی</dt>
                  <dd className="font-bold">{selectedBakery?.name ?? "—"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-tart-muted">روزها</dt>
                  <dd className="max-w-[190px] text-left font-bold leading-6">
                    {selectedDays.length > 0 ? selectedDays.map((day) => weekdays[day] ?? "—").join("، ") : "انتخاب نشده"}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-tart-muted">اقلام</dt>
                  <dd className="font-nums font-bold">{faNumber(selectedItems.length)} قلم</dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-tart-charcoal/8 pt-2 text-sm font-extrabold">
                  <dt>جمع هفتگی</dt>
                  <dd className="font-nums text-tart-red-dark">{formatToman(weeklyTotal, false)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-[11px] leading-6 text-tart-muted">
                مبلغ هر سفارش روز است؛ برای هر روز انتخابی پیش‌نویس ساخته می‌شود و پیش از مهلت آن را تأیید یا رد می‌کنید.
              </p>
              <button
                type="submit"
                disabled={busy || !selectedBakery || selectedDays.length === 0 || selectedItems.length === 0}
                className="mt-4 w-full rounded-full bg-tart-red px-6 py-3.5 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "در حال فعال‌کردن…" : "فعال‌کردن سفارش هفتگی"}
              </button>
              <p className="mt-3 text-[11px] leading-6 text-tart-muted">
                با فعال‌کردن، پیش‌نویس روزهای انتخابی در دو هفتهٔ پیش‌رو ساخته می‌شود و پیامک یادآوری می‌رسد.
              </p>
            </section>
          </aside>
        </div>
      )}
    </form>
  );
}
