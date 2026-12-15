"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface SettingRow {
  key: string;
  value: unknown;
  group_name: string | null;
}

const groupTitles: Record<string, string> = {
  general: "عمومی و برند",
  seo: "سئو",
  shipping: "ارسال و تحویل",
  payment: "پرداخت",
  notification: "اعلان‌ها"
};

export default function SettingsForm({ settings }: { settings: SettingRow[] }) {
  const router = useRouter();
  const [values, setValues] = useState<Record<string, string>>(
    Object.fromEntries(settings.map((row) => [row.key, JSON.stringify(row.value, null, 0)]))
  );
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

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

  const groups = [...new Set(settings.map((row) => row.group_name ?? "general"))];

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
            {settings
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
      <p className="rounded-2xl border border-dashed border-tart-charcoal/15 p-3 text-xs leading-6 text-tart-muted">
        مقدار هر تنظیم یک شیء JSON است (مثلاً {"{"}"phoneDisplay":"۰۵۱-۵۵۲۵۳۵۱۰"{ "}"}). تغییرات در تاریخچهٔ Audit Log ثبت می‌شود.
      </p>
    </div>
  );
}
