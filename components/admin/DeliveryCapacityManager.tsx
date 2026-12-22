"use client";

import { useEffect, useRef, useState } from "react";
import { useAdminLiveTick } from "@/components/admin/AdminLive";
import { faNumber } from "@/lib/money";
import { DELIVERY_METHODS, DELIVERY_SLOTS, type DeliveryMethod, type DeliverySlot } from "@/lib/delivery-slots";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { showAdminToast } from "@/components/admin/AdminToast";

type CapacityEntry = {
  method: DeliveryMethod;
  slot: DeliverySlot;
  capacity: number;
  reserved: number;
  remaining: number;
};

const methodLabels: Record<DeliveryMethod, string> = { pickup: "تحویل حضوری", courier: "ارسال با پیک" };
const methodDescriptions: Record<DeliveryMethod, string> = {
  pickup: "سقف سفارش‌هایی که در مجتمع تحویل گرفته می‌شوند.",
  courier: "سقف سفارش‌هایی که با پیک ارسال می‌شوند."
};
const inputClass = "w-24 rounded-lg border border-tart-charcoal/12 bg-tart-cream px-3 py-2 text-left font-nums focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red";

function entryKey(method: DeliveryMethod, slot: DeliverySlot): string {
  return `${method}|${slot}`;
}

export default function DeliveryCapacityManager({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(initialDate);
  const [capacities, setCapacities] = useState<CapacityEntry[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const liveTick = useAdminLiveTick();
  const loadedDate = useRef<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const dateChanged = loadedDate.current !== date;
    if (dateChanged) {
      loadedDate.current = date;
      setLoading(true);
      setLoadError(null);
    }
    fetch(`/api/admin/delivery-capacity?date=${encodeURIComponent(date)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message ?? "خواندن ظرفیت تحویل انجام نشد.");
        setCapacities(result.capacities as CapacityEntry[]);
        setLoadError(null);
        /* در تازه‌سازی خودکار، ورودی‌های در حال ویرایش کاربر پاک نمی‌شوند */
        if (dateChanged) setDrafts({});
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "خواندن ظرفیت تحویل انجام نشد.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, liveTick]);

  async function save() {
    if (loading || saving || !capacities.length) return;
    const values = capacities.map((entry) => {
      const raw = drafts[entryKey(entry.method, entry.slot)] ?? String(entry.capacity);
      const capacity = Number(raw);
      return { method: entry.method, slot: entry.slot, capacity };
    });
    if (values.some((entry) => !Number.isInteger(entry.capacity) || entry.capacity < 0 || entry.capacity > 10000)) {
      showAdminToast("err", "ظرفیت باید عددی صحیح از صفر تا ۱۰٬۰۰۰ باشد.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/delivery-capacity", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, capacities: values })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ذخیرهٔ ظرفیت انجام نشد.");

      const refresh = await fetch(`/api/admin/delivery-capacity?date=${encodeURIComponent(date)}`, { cache: "no-store" });
      const refreshed = await refresh.json();
      if (!refresh.ok || !refreshed.ok) throw new Error("ظرفیت ذخیره شد، اما بازخوانی وضعیت سفارش‌ها انجام نشد.");
      setCapacities(refreshed.capacities as CapacityEntry[]);
      setDrafts({});
      showAdminToast("ok", result.message);
    } catch (error) {
      showAdminToast("err", error instanceof Error ? error.message : "ذخیرهٔ ظرفیت انجام نشد.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold">ظرفیت بازه‌های تحویل</h1>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-tart-muted">برای هر روز، روش تحویل و بازه، سقف سفارش را تعیین کنید. بازهٔ بدون ظرفیت در تسویه نمایش داده نمی‌شود.</p>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">روز تحویل</span>
          <JalaliDatePicker
            value={date}
            onChange={setDate}
            min={initialDate}
            className="rounded-xl border border-tart-charcoal/10 bg-white px-4 py-3 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red"
            ariaLabel="انتخاب روز تحویل"
          />
        </label>
      </header>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-tart-charcoal/8 bg-tart-charcoal px-5 py-4 text-white">
        <strong className="text-sm">برنامهٔ همان روز</strong>
        <span className="text-xs leading-6 text-white/70">ظرفیت تعداد کل سفارش‌هاست؛ سفارش‌های لغوشده در شمارش نیستند. اگر ظرفیت را از سفارش‌های فعلی کمتر کنید، سفارش تازه‌ای پذیرفته نمی‌شود تا تعداد رزروها پایین‌تر بیاید.</span>
      </div>

      {loadError && <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">{loadError}</p>}

      {loading ? (
        <p className="tart-loading rounded-2xl bg-white p-8 text-center text-sm text-tart-muted">در حال خواندن ظرفیت‌ها…</p>
      ) : !loadError ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {DELIVERY_METHODS.map((method) => (
            <section key={method} className="overflow-hidden rounded-2xl border border-tart-charcoal/8 bg-white">
              <header className="border-b border-tart-charcoal/8 px-5 py-4">
                <h2 className="font-extrabold">{methodLabels[method]}</h2>
                <p className="mt-1 text-xs text-tart-muted">{methodDescriptions[method]}</p>
              </header>
              <div className="divide-y divide-tart-charcoal/6">
                {DELIVERY_SLOTS.map((slot) => {
                  const entry = capacities.find((item) => item.method === method && item.slot === slot);
                  if (!entry) return null;
                  const key = entryKey(method, slot);
                  const raw = drafts[key] ?? String(entry.capacity);
                  const overCapacity = entry.reserved > Number(raw || 0);
                  return (
                    <div key={slot} className="grid gap-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center">
                      <div>
                        <h3 className="text-sm font-bold">{slot}</h3>
                        <p className={`mt-1 text-xs ${overCapacity ? "text-tart-red-dark" : "text-tart-muted"}`}>
                          {faNumber(entry.reserved)} سفارش ثبت‌شده
                          {overCapacity ? " · بیش از سقف تعیین‌شده" : entry.capacity > 0 ? ` · ${faNumber(Math.max(0, Number(raw || 0) - entry.reserved))} جای خالی` : " · بازه بسته"}
                        </p>
                      </div>
                      <label className="flex items-center gap-2">
                        <span className="text-xs font-bold text-tart-muted">سقف سفارش</span>
                        <input
                          type="number"
                          min={0}
                          max={10000}
                          step={1}
                          inputMode="numeric"
                          dir="ltr"
                          aria-label={`ظرفیت ${methodLabels[method]}، ${slot}`}
                          value={raw}
                          onChange={(event) => setDrafts((current) => ({ ...current, [key]: event.target.value }))}
                          className={inputClass}
                        />
                      </label>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : null}

      <div className="flex justify-end">
        <button type="button" disabled={loading || saving || Boolean(loadError)} onClick={() => void save()} className="min-h-11 rounded-full bg-tart-red px-7 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tart-red">
          {saving ? "در حال ذخیره…" : "ذخیرهٔ ظرفیت‌ها"}
        </button>
      </div>
    </div>
  );
}
