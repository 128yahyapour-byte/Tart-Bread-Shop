"use client";

import { useCallback, useEffect, useState } from "react";

type KeyState = { set: boolean; source: "env" | "panel" | "none" };

type SmsStatus = {
  ok: boolean;
  source: "env" | "panel" | "none";
  keys: { username: KeyState; password: KeyState; sender: KeyState };
  configured: boolean;
  envConfigured: boolean;
  connection: { ok: boolean; message: string; retStatus: number | null };
  credit: number | null;
  costPerSms: number;
  estimatedMessages: number | null;
  threshold: number;
  low: boolean;
};

const keyLabels: Record<string, string> = {
  username: "نام کاربری",
  password: "رمز پنل",
  sender: "خط فرستنده"
};

const sourceLabels: Record<string, string> = {
  env: "متغیر محیطی",
  panel: "پنل مدیریت",
  none: "تنظیم نشده"
};

function fa(value: number | null, digits = 0): string {
  if (value === null) return "—";
  return value.toLocaleString("fa-IR", { maximumFractionDigits: digits });
}

/** کارت وضعیت اتصال، کلیدها و اعتبار پیامک؛ همیشه در بالای صفحهٔ پیامک‌ها دیده می‌شود */
export default function SmsConnectionCard({ canManageKeys }: { canManageKeys: boolean }) {
  const [status, setStatus] = useState<SmsStatus | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ok" | "error">("loading");
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ username: "", password: "", sender: "", costPerSms: "" });
  const [busy, setBusy] = useState<"check" | "save" | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    setBusy("check");
    setResult(null);
    try {
      const response = await fetch("/api/admin/sms/status", { cache: "no-store" });
      const data = await response.json();
      if (response.ok && data?.ok) {
        setStatus(data as SmsStatus);
        setForm((current) => ({
          ...current,
          username: current.username || (data.source !== "none" ? "" : ""),
          costPerSms: current.costPerSms || String(data.costPerSms ?? "")
        }));
        setLoadState("ok");
      } else {
        setLoadState("error");
      }
    } catch {
      setLoadState("error");
    } finally {
      setBusy(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy("save");
    setResult(null);
    try {
      const payload: Record<string, unknown> = {
        username: form.username.trim(),
        sender: form.sender.trim()
      };
      if (form.password) payload.password = form.password;
      const cost = Number(form.costPerSms);
      if (Number.isFinite(cost) && cost > 0) payload.costPerSms = cost;
      const response = await fetch("/api/admin/sms/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      setResult({ ok: Boolean(data.ok), text: data.message ?? "ذخیره نشد." });
      if (data.ok) {
        setShowForm(false);
        setForm({ username: "", password: "", sender: "", costPerSms: form.costPerSms });
        await load();
      }
    } catch {
      setResult({ ok: false, text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(null);
    }
  }

  const connected = status?.connection?.ok ?? false;
  const credit = status?.credit ?? null;
  const estimated = status?.estimatedMessages ?? null;
  const low = status?.low ?? false;
  const configured = status?.configured ?? false;

  return (
    <section
      aria-label="اتصال و کلیدهای پیامک"
      className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`h-3 w-3 shrink-0 rounded-full ${loadState !== "ok" ? "bg-tart-gold" : connected ? "bg-tart-green" : "bg-tart-red"}`}
          />
          <div>
            <p className="text-sm font-extrabold">
              {loadState === "loading" ? "در حال بررسی اتصال…" : loadState === "error" ? "وضعیت اتصال خوانده نشد" : connected ? "اتصال به فراپیامک برقرار است" : "اتصال به فراپیامک برقرار نیست"}
            </p>
            {loadState === "ok" && status && (
              <p className="mt-0.5 text-xs leading-5 text-tart-muted">{status.connection.message}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy !== null}
            className="rounded-xl border border-tart-charcoal/12 px-3.5 py-2 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
          >
            {busy === "check" ? "بررسی…" : "بررسی اتصال"}
          </button>
          {canManageKeys && (
            <button
              type="button"
              onClick={() => setShowForm((open) => !open)}
              className="rounded-xl bg-tart-charcoal px-3.5 py-2 text-[11px] font-bold text-white transition hover:opacity-90"
            >
              {showForm ? "بستن فرم" : "مدیریت کلیدها"}
            </button>
          )}
        </div>
      </div>

      {loadState === "ok" && status && (
        <>
          <div className="mt-3 flex flex-wrap gap-2" role="list" aria-label="وضعیت کلیدها">
            {(["username", "password", "sender"] as const).map((key) => {
              const keyState = status.keys[key];
              return (
                <span
                  key={key}
                  role="listitem"
                  className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold ${keyState.set ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
                >
                  <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${keyState.set ? "bg-tart-green" : "bg-tart-red"}`} />
                  {keyLabels[key]}: {keyState.set ? "تنظیم شده" : "تنظیم نشده"}
                  <span className="text-[9px] font-medium opacity-75">({sourceLabels[keyState.source]})</span>
                </span>
              );
            })}
            {status.source !== "none" && (
              <span className="rounded-full bg-tart-cream px-3 py-1 text-[10px] font-bold text-tart-brown">
                منبع فعال: {sourceLabels[status.source]}
              </span>
            )}
          </div>

          {configured && (
            <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl bg-tart-cream px-4 py-3">
              <p className="text-xs text-tart-brown">
                اعتبار پنل: <strong className="font-nums text-sm">{fa(credit, 2)}</strong>
              </p>
              <p className="text-xs text-tart-brown">
                تعداد پیامک تقریبی: <strong className="font-nums text-sm">{fa(estimated)}</strong>
                <span className="mr-1 text-[10px] text-tart-muted">(هر پیامک {fa(status.costPerSms, 2)} واحد)</span>
              </p>
            </div>
          )}

          {low && (
            <p role="alert" className="mt-3 rounded-xl bg-tart-red/8 px-4 py-3 text-xs leading-6 text-tart-red-dark">
              هشدار: اعتبار پیامک کم است — حدود {fa(estimated)} پیامک باقی مانده (آستانهٔ هشدار {fa(status.threshold)} پیامک). پنل فراپیامک را شارژ کنید تا پیامک‌های سفارش و کد ورود قطع نشوند.
            </p>
          )}
        </>
      )}

      {result && (
        <p role="status" className={`mt-3 rounded-xl px-4 py-2.5 text-xs leading-6 ${result.ok ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {result.text}
        </p>
      )}

      {canManageKeys && showForm && (
        <form onSubmit={save} className="mt-3 space-y-3 rounded-xl border border-tart-charcoal/8 p-4">
          {status?.envConfigured && (
            <p className="rounded-lg bg-tart-gold/12 px-3 py-2 text-[10px] leading-5 text-tart-brown">
              متغیرهای محیطی FARAPAYAMAK_* تنظیم شده‌اند و اولویت دارند؛ برای استفاده از کلیدهای این فرم، آن‌ها را از تنظیمات اپ لیارا حذف کنید.
            </p>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-bold text-tart-charcoal">
              نام کاربری پنل فراپیامک
              <input
                dir="ltr"
                value={form.username}
                onChange={(event) => setForm({ ...form, username: event.target.value })}
                placeholder="مثلاً 9358424402"
                className="mt-1 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-bold text-tart-charcoal">
              رمز پنل {status?.keys.password.set ? "(خالی = رمز قبلی بماند)" : ""}
              <input
                dir="ltr"
                type="password"
                value={form.password}
                onChange={(event) => setForm({ ...form, password: event.target.value })}
                autoComplete="new-password"
                className="mt-1 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-bold text-tart-charcoal">
              شمارهٔ خط فرستنده
              <input
                dir="ltr"
                value={form.sender}
                onChange={(event) => setForm({ ...form, sender: event.target.value })}
                placeholder="مثلاً 10009358424402"
                className="mt-1 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm font-normal"
              />
            </label>
            <label className="block text-xs font-bold text-tart-charcoal">
              هزینهٔ هر پیامک (واحد اعتبار پنل)
              <input
                dir="ltr"
                inputMode="decimal"
                value={form.costPerSms}
                onChange={(event) => setForm({ ...form, costPerSms: event.target.value })}
                className="mt-1 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2.5 text-sm font-normal"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={busy !== null}
            className="rounded-xl bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:opacity-90 disabled:opacity-50"
          >
            {busy === "save" ? "در حال ذخیره و بررسی…" : "ذخیره و بررسی اتصال"}
          </button>
        </form>
      )}
    </section>
  );
}
