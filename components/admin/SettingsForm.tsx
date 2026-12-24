"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveData } from "@/components/admin/AdminLive";

interface SettingRow {
  key: string;
  value: unknown;
  group_name: string | null;
}

type DeliveryZoneSetting = { id: string; name: string; cash_on_delivery_enabled: boolean };

const groupTitles: Record<string, string> = {
  general: "عمومی و برند",
  seo: "سئو",
  shipping: "ارسال و تحویل",
  payment: "پرداخت",
  notification: "اعلان‌ها"
};

export default function SettingsForm({ settings, deliveryZones }: { settings: SettingRow[]; deliveryZones: DeliveryZoneSetting[] }) {
  const router = useRouter();
  const [values, setValues] = useLiveData<Record<string, string>>(
    Object.fromEntries(settings.map((row) => [row.key, JSON.stringify(row.value, null, 0)]))
  );
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [zoneBusy, setZoneBusy] = useState<string | null>(null);
  const [zoneFlags, setZoneFlags] = useLiveData<Record<string, boolean>>(
    Object.fromEntries(deliveryZones.map((zone) => [zone.id, zone.cash_on_delivery_enabled]))
  );

  async function saveZone(zone: DeliveryZoneSetting) {
    setZoneBusy(zone.id);
    setStatus(null);
    try {
      const response = await fetch(`/api/admin/delivery-zones/${zone.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cashOnDeliveryEnabled: zoneFlags[zone.id] })
      });
      const result = await response.json();
      setStatus({ type: result.ok ? "ok" : "err", text: result.message });
      if (result.ok) router.refresh();
    } catch {
      setStatus({ type: "err", text: "ذخیرهٔ تنظیم محدوده انجام نشد؛ دوباره تلاش کنید." });
    } finally {
      setZoneBusy(null);
    }
  }

  async function save(row: SettingRow) {
    setBusy(row.key);
    setStatus(null);
    const response = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: row.key, value: values[row.key], group: row.group_name ?? "general" })
    });
    const result = await response.json();
    setBusy(null);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) router.refresh();
  }

  /* تنظیم «announcement» با بخش مخصوص خودش ویرایش می‌شود، نه با JSON خام */
  const visibleSettings = settings.filter((row) => row.key !== "announcement");
  const groups = [...new Set(visibleSettings.map((row) => (row.group_name ?? "general")))];

  return (
    <div className="space-y-5">
      {status && (
        <p role="status" className={`rounded-2xl px-4 py-3 text-sm ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}
      {groups.map((group) => (
        <div key={group} className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <h2 className="mb-4 text-base font-extrabold">{groupTitles[group] ?? group}</h2>
          <div className="space-y-3">
            {visibleSettings
              .filter((row) => (row.group_name ?? "general") === group)
              .map((row) => (
                <div key={row.key} className="flex flex-wrap items-end gap-2">
                  <label className="min-w-64 flex-1">
                    <span className="mb-1.5 block font-latin text-xs font-bold text-[#4a423a]" dir="ltr">{row.key}</span>
                    <textarea
                      rows={2}
                      dir="ltr"
                      value={values[row.key] ?? ""}
                      onChange={(event) => setValues({ ...values, [row.key]: event.target.value })}
                      className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-left font-mono text-xs"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void save(row)}
                    disabled={busy === row.key}
                    className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
                  >
                    {busy === row.key ? "…" : "ذخیره"}
                  </button>
                </div>
              ))}
          </div>
        </div>
      ))}
      <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-base font-extrabold">پرداخت در محل بر اساس محدوده</h2>
        <p className="mb-4 mt-1 text-xs leading-6 text-tart-muted">امکان پرداخت هنگام تحویل را برای هر محدودهٔ فعال جداگانه روشن یا خاموش کنید.</p>
        {deliveryZones.length ? (
          <div className="space-y-3">
            {deliveryZones.map((zone) => (
              <div key={zone.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-tart-cream px-4 py-3">
                <span className="text-sm font-bold">{zone.name}</span>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={Boolean(zoneFlags[zone.id])}
                      onChange={(event) => setZoneFlags({ ...zoneFlags, [zone.id]: event.target.checked })}
                      className="h-4 w-4 accent-tart-red"
                    />
                    پرداخت در محل مجاز است
                  </label>
                  <button
                    type="button"
                    onClick={() => void saveZone(zone)}
                    disabled={zoneBusy === zone.id}
                    className="rounded-full border border-tart-charcoal/15 bg-white px-4 py-2 text-xs font-bold disabled:opacity-50"
                  >
                    {zoneBusy === zone.id ? "…" : "ذخیره"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="rounded-xl bg-tart-gold/10 p-3 text-xs text-tart-brown">پس از اجرای migration پرداخت‌ها، محدوده‌های فعال اینجا نمایش داده می‌شوند.</p>
        )}
      </section>
      <p className="rounded-2xl border border-dashed border-tart-charcoal/15 p-3 text-xs leading-6 text-tart-muted">
        مقدار هر تنظیم یک شیء JSON است (مثلاً {'{"phoneDisplay":"۰۵۱-۵۵۲۵۳۵۱۰"}'}). برای مقصد کارت‌به‌کارت، در تنظیم «payment» فیلدهای bankName، cardNumber و cardHolder را وارد کنید؛ برای واتساپ، mobile معتبر را در «social.whatsapp» ثبت کنید. تغییرات در تاریخچهٔ Audit Log ثبت می‌شود.
      </p>
    </div>
  );
}
