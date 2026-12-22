import { confirmAction } from "@/components/admin/AdminConfirm";

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatJalali } from "@/lib/jalali";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { faNumber } from "@/lib/money";
import type { FlourDelivery } from "@/lib/flour";

type Notice = { type: "ok" | "err"; text: string };

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";
const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

function dateLabel(date: string): string {
  return formatJalali(`${date}T12:00:00+03:30`, true);
}

function formatWeight(value: number): string {
  const amount = Number(value) || 0;
  return `${amount.toLocaleString("fa-IR", { maximumFractionDigits: 2, useGrouping: false })} کیلوگرم`;
}

export default function FlourManager({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  const [deliveries, setDeliveries] = useState<FlourDelivery[]>([]);
  const [totalSacks, setTotalSacks] = useState(0);
  const [totalWeight, setTotalWeight] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [supplierName, setSupplierName] = useState("");
  const [sackCount, setSackCount] = useState("");
  const [weightPerSack, setWeightPerSack] = useState("");
  const [lotNumber, setLotNumber] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    setDeliveries([]);
    setTotalSacks(0);
    setTotalWeight(0);
    fetch(`/api/admin/flour?date=${encodeURIComponent(date)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) {
          throw new Error(result.message ?? "خواندن تحویل‌های آرد این روز انجام نشد.");
        }
        setDeliveries((result.deliveries ?? []) as FlourDelivery[]);
        setTotalSacks(Number(result.totalSacks) || 0);
        setTotalWeight(Number(result.totalWeight) || 0);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "خواندن تحویل‌های آرد این روز انجام نشد.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, reloadKey]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setNotice(null);
    const supplier = supplierName.trim();
    if (supplier.length < 2) {
      setNotice({ type: "err", text: "نام تأمین‌کننده را وارد کنید." });
      return;
    }
    const trimmedSacks = sackCount.trim();
    const sacks = Number(trimmedSacks);
    if (trimmedSacks === "" || !Number.isFinite(sacks) || !Number.isInteger(sacks) || sacks < 1) {
      setNotice({ type: "err", text: "تعداد کیسه‌ها باید عدد صحیح و دست‌کم ۱ باشد." });
      return;
    }
    if (sacks > 100000) {
      setNotice({ type: "err", text: "تعداد کیسه‌ها بیش از حد مجاز است." });
      return;
    }
    const trimmedWeight = weightPerSack.trim();
    const weight = Number(trimmedWeight);
    if (trimmedWeight === "" || !Number.isFinite(weight) || weight <= 0) {
      setNotice({ type: "err", text: "وزن هر کیسه باید عددی بزرگ‌تر از صفر باشد." });
      return;
    }
    if (weight > 100000) {
      setNotice({ type: "err", text: "وزن هر کیسه بیش از حد مجاز است." });
      return;
    }
    const lot = lotNumber.trim();
    if (!lot) {
      setNotice({ type: "err", text: "شمارهٔ لات را وارد کنید." });
      return;
    }
    if (lot.length > 100) {
      setNotice({ type: "err", text: "شمارهٔ لات طولانی است." });
      return;
    }
    if (note.trim().length > 500) {
      setNotice({ type: "err", text: "یادداشت طولانی است؛ حداکثر ۵۰۰ نویسه." });
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/flour", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          supplierName: supplier,
          sackCount: sacks,
          weightPerSack: weight,
          lotNumber: lot,
          note: note.trim()
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setNotice({ type: "err", text: result.message ?? "ثبت تحویل آرد انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      setNotice({ type: "ok", text: result.message ?? "تحویل آرد ثبت شد." });
      setSupplierName("");
      setSackCount("");
      setWeightPerSack("");
      setLotNumber("");
      setNote("");
      setReloadKey((value) => value + 1);
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setSaving(false);
    }
  }

  async function remove(delivery: FlourDelivery) {
    if (removingId) return;
    if (!(await confirmAction(`ردیف تحویل آرد «${delivery.supplier_name}» حذف شود؟`))) return;
    setNotice(null);
    setRemovingId(delivery.id);
    try {
      const response = await fetch(`/api/admin/flour/${encodeURIComponent(delivery.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setNotice({ type: "err", text: result.message ?? "حذف ردیف تحویل آرد انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      setNotice({ type: "ok", text: result.message ?? "ردیف تحویل آرد حذف شد." });
      setReloadKey((value) => value + 1);
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-bold text-tart-red-dark">ثبت ورود آرد</p>
        <h1 className="mt-1 text-2xl font-extrabold">دفتر تحویل آرد</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-tart-muted">
          تحویل‌های آرد هر روز تهران را با نام تأمین‌کننده، تعداد کیسه، وزن هر کیسه و شمارهٔ لات ثبت کنید؛ ردیف اشتباه را می‌توانید حذف کنید.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr]">
        <label className="block rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">روز تهران</span>
          <JalaliDatePicker
            value={date}
            onChange={(value) => {
              setDate(value);
              setNotice(null);
            }}
            className={`${inputClass} text-left font-nums`}
            ariaLabel="انتخاب روز تحویل آرد"
          />
          <span className="mt-2 block text-[11px] text-tart-muted">{date ? dateLabel(date) : "روز را انتخاب کنید"}</span>
        </label>
        <article className="rounded-2xl border border-tart-red/15 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">تعداد کیسه‌ها</p>
          <p className="mt-2 font-nums text-2xl font-extrabold text-tart-red-dark">
            {faNumber(totalSacks)} <span className="text-sm font-bold">کیسه</span>
          </p>
        </article>
        <article className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">وزن کل</p>
          <p className="mt-2 font-nums text-2xl font-extrabold">{formatWeight(totalWeight)}</p>
        </article>
      </div>

      {notice && (
        <p
          role={notice.type === "err" ? "alert" : "status"}
          aria-live="polite"
          className={`rounded-xl px-4 py-3 text-sm leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
        >
          {notice.text}
        </p>
      )}

      <form onSubmit={(event) => void save(event)} className="space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-base font-extrabold">ثبت تحویل تازه</h2>
        <label className="block">
          <span className={labelClass}>نام تأمین‌کننده</span>
          <input
            value={supplierName}
            onChange={(event) => {
              setSupplierName(event.target.value);
              setNotice(null);
            }}
            className={inputClass}
            placeholder="نام تأمین‌کنندهٔ آرد"
            required
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={labelClass}>تعداد کیسه‌ها</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              dir="ltr"
              value={sackCount}
              onChange={(event) => {
                setSackCount(event.target.value);
                setNotice(null);
              }}
              className={`${inputClass} text-left font-nums`}
              placeholder="مثلاً ۲۰"
              required
            />
          </label>
          <label className="block">
            <span className={labelClass}>وزن هر کیسه (کیلوگرم)</span>
            <input
              type="number"
              inputMode="decimal"
              min={0.01}
              step={0.01}
              dir="ltr"
              value={weightPerSack}
              onChange={(event) => {
                setWeightPerSack(event.target.value);
                setNotice(null);
              }}
              className={`${inputClass} text-left font-nums`}
              placeholder="مثلاً ۴۰"
              required
            />
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className={labelClass}>شمارهٔ لات</span>
            <input
              dir="ltr"
              value={lotNumber}
              onChange={(event) => {
                setLotNumber(event.target.value);
                setNotice(null);
              }}
              maxLength={100}
              className={`${inputClass} text-left font-latin`}
              placeholder="LOT-1404-01"
              required
            />
          </label>
          <label className="block">
            <span className={labelClass}>یادداشت (اختیاری)</span>
            <input
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setNotice(null);
              }}
              maxLength={500}
              className={inputClass}
              placeholder="مثلاً: بار اول امروز"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-50"
        >
          {saving ? "در حال ثبت…" : "ثبت تحویل"}
        </button>
      </form>

      <section
        className="overflow-hidden rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        aria-labelledby="flour-list-title"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-tart-charcoal/8 p-4">
          <div>
            <h2 id="flour-list-title" className="text-base font-extrabold">تحویل‌های {date ? dateLabel(date) : "این روز"}</h2>
            <p className="mt-1 text-xs text-tart-muted">تحویل‌های آرد ثبت‌شده در این روز</p>
          </div>
          <span className="rounded-full bg-tart-cream px-3 py-1 text-xs font-bold text-tart-muted">{faNumber(deliveries.length)} ردیف</span>
        </div>

        {loading ? (
          <p role="status" className="p-8 text-center text-sm text-tart-muted">در حال خواندن تحویل‌های آرد این روز…</p>
        ) : loadError ? (
          <p role="alert" className="m-4 rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">{loadError}</p>
        ) : deliveries.length === 0 ? (
          <p className="p-10 text-center text-sm leading-7 text-tart-muted">برای این روز هنوز تحویلی ثبت نشده است.</p>
        ) : (
          <ul className="divide-y divide-tart-charcoal/6">
            {deliveries.map((delivery) => (
              <li key={delivery.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <strong className="block text-sm">{delivery.supplier_name}</strong>
                  <span className="mt-0.5 block text-[11px] text-tart-muted">
                    لات: <span dir="ltr" className="font-latin">{delivery.lot_number}</span>
                  </span>
                  {delivery.note && <p className="mt-1 text-xs leading-6 text-tart-muted">{delivery.note}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-full bg-tart-cream px-3 py-1 font-nums text-xs font-bold text-tart-brown">
                    {faNumber(delivery.sack_count)} کیسه
                  </span>
                  <span className="font-nums text-sm font-extrabold">{formatWeight(delivery.total_weight)}</span>
                  <button
                    type="button"
                    onClick={() => void remove(delivery)}
                    disabled={removingId === delivery.id}
                    aria-label={`حذف تحویل آرد ${delivery.supplier_name}`}
                    className="rounded-full border border-tart-red/25 px-3 py-1.5 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/5 disabled:opacity-50"
                  >
                    {removingId === delivery.id ? "در حال حذف…" : "حذف"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
