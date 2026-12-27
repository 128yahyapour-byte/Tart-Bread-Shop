"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import { showAdminToast } from "@/components/admin/AdminToast";
import { AdminInlineListSkeleton } from "@/components/admin/AdminSkeleton";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAdminLiveTick } from "@/components/admin/AdminLive";
import { DELIVERY_METHODS, DELIVERY_SLOTS, type DeliveryMethod, type DeliverySlot } from "@/lib/delivery-slots";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";

type Blackout = {
  id: string;
  delivery_date: string;
  delivery_method: DeliveryMethod;
  closed_slots: DeliverySlot[] | null;
  reason: string | null;
};

const methodLabels: Record<DeliveryMethod, string> = { pickup: "تحویل حضوری", courier: "ارسال با پیک" };
const weekdayLabels = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];

function shiftDate(date: string, offset: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(year, month - 1, day + offset, 12);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
}

function saturdayOf(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const value = new Date(year, month - 1, day, 12);
  return shiftDate(date, -((value.getDay() + 1) % 7));
}

function formatPersianDate(date: string): string {
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { weekday: "long", year: "numeric", month: "long", day: "numeric" })
    .format(new Date(`${date}T12:00:00`));
}

export default function DeliveryBlackoutManager({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  const [methods, setMethods] = useState<DeliveryMethod[]>([]);
  const [slots, setSlots] = useState<DeliverySlot[]>([]);
  const [reason, setReason] = useState("");
  const [blackouts, setBlackouts] = useState<Blackout[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const liveTick = useAdminLiveTick();
  const hasLoaded = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    if (!hasLoaded.current) setLoading(true);
    if (!hasLoaded.current) setLoadError("");
    fetch("/api/admin/delivery-blackouts", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message ?? "خواندن محدودیت‌های تحویل انجام نشد.");
        setBlackouts(result.blackouts as Blackout[]);
        setLoadError("");
      })
      .catch((error) => {
        if (!controller.signal.aborted && !hasLoaded.current) setLoadError(error instanceof Error ? error.message : "خواندن محدودیت‌های تحویل انجام نشد.");
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          hasLoaded.current = true;
        }
      });
    return () => controller.abort();
  }, [reloadKey, liveTick]);

  const weekDates = useMemo(() => {
    const start = saturdayOf(date);
    return weekdayLabels.map((label, index) => ({ label, date: shiftDate(start, index) }));
  }, [date]);

  const groupedBlackouts = useMemo(() => {
    const groups = new Map<string, Blackout[]>();
    for (const entry of blackouts) groups.set(entry.delivery_date, [...(groups.get(entry.delivery_date) ?? []), entry]);
    return [...groups.entries()];
  }, [blackouts]);

  function toggleMethod(method: DeliveryMethod, checked: boolean) {
    setMethods((current) => checked ? [...current, method] : current.filter((entry) => entry !== method));
  }

  function toggleSlot(slot: DeliverySlot, checked: boolean) {
    setSlots((current) => checked ? [...current, slot] : current.filter((entry) => entry !== slot));
  }

  async function save() {
    if (saving || loading) return;
    if (!methods.length) {
      showAdminToast("err", "روش تحویل را انتخاب کنید.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/admin/delivery-blackouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, methods, slots, reason })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ذخیرهٔ محدودیت انجام نشد.");
      showAdminToast("ok", result.message);
      setReason("");
      setMethods([]);
      setSlots([]);
      setReloadKey((value) => value + 1);
    } catch (error) {
      showAdminToast("err", error instanceof Error ? error.message : "ذخیرهٔ محدودیت انجام نشد.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(entry: Blackout) {
    const detail = entry.closed_slots?.length ? entry.closed_slots.join("، ") : "تمام روز";
    if (!(await confirmAction(`بسته‌شدن ${methodLabels[entry.delivery_method]}، ${detail} در ${formatPersianDate(entry.delivery_date)} لغو شود؟`))) return;
    setRemovingId(entry.id);
    try {
      const response = await fetch(`/api/admin/delivery-blackouts/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "بازکردن زمان تحویل انجام نشد.");
      showAdminToast("ok", result.message);
      setReloadKey((value) => value + 1);
    } catch (error) {
      showAdminToast("err", error instanceof Error ? error.message : "بازکردن زمان تحویل انجام نشد.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">برنامه‌ریزی تحویل</p>
          <h1 className="mt-1 text-2xl font-extrabold">روزهای بدون تحویل</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-tart-muted">روز کامل یا بازه‌های مشخص را برای تحویل حضوری، پیک یا هر دو ببندید.</p>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">انتخاب تاریخ</span>
          <JalaliDatePicker
            value={date}
            onChange={setDate}
            min={initialDate}
            className="rounded-xl border border-tart-charcoal/10 bg-white px-4 py-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red"
            ariaLabel="انتخاب تاریخ بستن تحویل"
          />
        </label>
      </header>

      <section className="rounded-2xl border border-tart-charcoal/8 bg-white p-4" aria-label="انتخاب تاریخ هفتگی">
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {weekDates.map((entry) => {
            const active = entry.date === date;
            const dateLabel = new Intl.DateTimeFormat("fa-IR-u-ca-persian", { day: "numeric", month: "short" }).format(new Date(`${entry.date}T12:00:00`));
            return (
              <button key={entry.date} type="button" aria-pressed={active} disabled={entry.date < initialDate} onClick={() => setDate(entry.date)} className={`rounded-xl border px-2 py-3 text-center transition disabled:cursor-not-allowed disabled:opacity-35 ${active ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/8 bg-tart-cream hover:border-tart-red/35"}`}>
                <span className="block text-[10px] font-bold">{entry.label}</span>
                <span className="mt-1 block text-xs font-nums">{dateLabel}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section id="blackout-form" className="scroll-mt-24 rounded-2xl border border-tart-charcoal/8 bg-white p-5" aria-labelledby="add-blackout-title">
        <div className="mb-4">
          <h2 id="add-blackout-title" className="font-extrabold">افزودن محدودیت</h2>
          <p className="mt-1 text-xs leading-6 text-tart-muted">تاریخ انتخاب‌شده: {formatPersianDate(date)}. اگر بازه‌ای انتخاب نکنید، تمام روز بسته می‌شود.</p>
        </div>

        <div className="grid gap-5 lg:grid-cols-2">
          <fieldset>
            <legend className="mb-2 text-xs font-bold">روش تحویل</legend>
            <div className="flex flex-wrap gap-2">
              {DELIVERY_METHODS.map((method) => (
                <label key={method} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${methods.includes(method) ? "border-tart-red/30 bg-tart-red/8 text-tart-red-dark" : "border-tart-charcoal/10 bg-tart-cream"}`}>
                  <input type="checkbox" checked={methods.includes(method)} onChange={(event) => toggleMethod(method, event.target.checked)} className="accent-[#d92626]" />
                  {methodLabels[method]}
                </label>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-tart-muted">برای بستن هر دو روش، هر دو گزینه را انتخاب کنید.</p>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-xs font-bold">بازه‌های بسته</legend>
            <div className="flex flex-wrap gap-2">
              {DELIVERY_SLOTS.map((slot) => (
                <label key={slot} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${slots.includes(slot) ? "border-tart-red/30 bg-tart-red/8 text-tart-red-dark" : "border-tart-charcoal/10 bg-tart-cream"}`}>
                  <input type="checkbox" checked={slots.includes(slot)} onChange={(event) => toggleSlot(slot, event.target.checked)} className="accent-[#d92626]" />
                  {slot}
                </label>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-tart-muted">اگر هیچ بازه‌ای تیک نخورد، کل روز برای روش انتخاب‌شده بسته می‌شود.</p>
          </fieldset>
        </div>

        <div className="mt-5 flex flex-wrap items-end gap-3">
          <label className="min-w-64 flex-1">
            <span className="mb-1.5 block text-xs font-bold">دلیل داخلی (اختیاری)</span>
            <input value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} placeholder="مثلاً: تعطیلی مجتمع" className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm" />
          </label>
          <button type="button" disabled={saving || loading} onClick={() => void save()} className="min-h-11 rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50">
            {saving ? "در حال ذخیره…" : "بستن زمان تحویل"}
          </button>
        </div>
      </section>

      {loadError && <p role="alert" className="rounded-xl bg-tart-red/8 p-4 text-sm leading-6 text-tart-red-dark">{loadError}</p>}

      <section className="rounded-2xl border border-tart-charcoal/8 bg-white p-5" aria-labelledby="blackouts-list-title">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 id="blackouts-list-title" className="font-extrabold">محدودیت‌های ثبت‌شده</h2>
            <p className="mt-1 text-xs text-tart-muted">برای بازکردن یک روش یا بازه، × کنار برچسب آن را بزنید.</p>
          </div>
          <span className="rounded-full bg-tart-cream px-3 py-1 text-xs font-bold text-tart-muted">{blackouts.length.toLocaleString("fa-IR")} مورد</span>
        </div>

        {loading ? (
          <AdminInlineListSkeleton rows={3} />
        ) : loadError ? null : groupedBlackouts.length === 0 ? (
          <AdminEmptyState
            title="همهٔ روزها و بازه‌های تحویل باز هستند."
            description="برای بستن یک روز یا چند بازهٔ مشخص، از فرم «افزودن محدودیت» بالا استفاده کنید."
            action={{ label: "افزودن محدودیت", href: "#blackout-form" }}
          />
        ) : (
          <ul className="divide-y divide-tart-charcoal/6">
            {groupedBlackouts.map(([deliveryDate, entries]) => (
              <li key={deliveryDate} className="py-4 first:pt-1 last:pb-1">
                <h3 className="mb-3 text-sm font-extrabold">{formatPersianDate(deliveryDate)}</h3>
                <div className="flex flex-wrap gap-2">
                  {entries.map((entry) => (
                    <span key={entry.id} className="inline-flex items-center gap-2 rounded-full bg-tart-red/8 py-1 pl-1 pr-3 text-[11px] font-bold text-tart-red-dark">
                      {methodLabels[entry.delivery_method]} · {entry.closed_slots?.length ? entry.closed_slots.join("، ") : "تمام روز"}
                      <button type="button" disabled={removingId === entry.id} onClick={() => void remove(entry)} aria-label={`بازکردن ${methodLabels[entry.delivery_method]} در ${formatPersianDate(entry.delivery_date)}`} className="grid h-6 w-6 place-items-center rounded-full bg-white text-sm leading-none transition hover:bg-tart-red hover:text-white disabled:opacity-50">×</button>
                    </span>
                  ))}
                </div>
                {entries.some((entry) => entry.reason) && (
                  <p className="mt-2 text-[11px] text-tart-muted">دلیل داخلی: {entries.filter((entry) => entry.reason).map((entry) => entry.reason).join(" · ")}</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
