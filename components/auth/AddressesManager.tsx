"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Address {
  id: string;
  title: string | null;
  full_address: string;
  city: string | null;
  recipient_name: string | null;
  recipient_phone: string | null;
  is_default: boolean;
}

const emptyForm = { title: "", full_address: "", city: "کاشمر", recipient_name: "", recipient_phone: "", is_default: false };

export default function AddressesManager({ initial }: { initial: Address[] }) {
  const router = useRouter();
  const [addresses, setAddresses] = useState(initial);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-sm";
  const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

  function startCreate() {
    setEditing("new");
    setForm(emptyForm);
  }

  function startEdit(address: Address) {
    setEditing(address.id);
    setForm({
      title: address.title ?? "",
      full_address: address.full_address,
      city: address.city ?? "کاشمر",
      recipient_name: address.recipient_name ?? "",
      recipient_phone: address.recipient_phone ?? "",
      is_default: address.is_default
    });
  }

  async function save() {
    setBusy(true);
    setStatus(null);
    const url = editing === "new" ? "/api/account/addresses" : `/api/account/addresses/${editing}`;
    const response = await fetch(url, {
      method: editing === "new" ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form)
    });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) {
      setEditing(null);
      router.refresh();
    }
  }

  async function remove(id: string) {
    if (!window.confirm("این نشانی حذف شود؟")) return;
    setBusy(true);
    const response = await fetch(`/api/account/addresses/${id}`, { method: "DELETE" });
    const result = await response.json();
    setBusy(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) router.refresh();
  }

  return (
    <div className="space-y-5">
      {status && (
        <p role="status" className={`rounded-2xl px-4 py-3 text-sm ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}

      {addresses.length === 0 && editing === null && (
        <p className="rounded-2xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
          هنوز نشانی ذخیره نکرده‌اید؛ برای ارسال با پیک، یک نشانی اضافه کنید.
        </p>
      )}

      {addresses.map((address) => (
        <div key={address.id} className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-sm">
              {address.title || "نشانی"} {address.is_default && <span className="rounded-full bg-tart-green/10 px-2 py-0.5 text-[10px] text-tart-green">پیش‌فرض</span>}
            </strong>
            <div className="flex gap-2">
              <button type="button" onClick={() => startEdit(address)} className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-xs font-bold transition hover:border-tart-red/40 hover:text-tart-red">
                ویرایش
              </button>
              <button type="button" onClick={() => void remove(address.id)} className="rounded-full border border-tart-red/30 px-3 py-1.5 text-xs font-bold text-tart-red transition hover:bg-tart-red/8">
                حذف
              </button>
            </div>
          </div>
          <p className="mt-2 text-sm leading-7 text-[#3a3a3a]">{address.full_address}</p>
          {(address.recipient_name || address.recipient_phone) && (
            <p className="mt-1 text-xs text-tart-muted">
              گیرنده: {address.recipient_name ?? "—"} · <span dir="ltr">{address.recipient_phone ?? "—"}</span>
            </p>
          )}
        </div>
      ))}

      {editing !== null && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          className="space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-6 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        >
          <h2 className="text-lg font-extrabold">{editing === "new" ? "نشانی جدید" : "ویرایش نشانی"}</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>عنوان (مثل «خانه» یا «محل کار»)</span>
              <input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>شهر</span>
              <input value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} className={inputClass} />
            </label>
            <label className="block sm:col-span-2">
              <span className={labelClass}>نشانی کامل</span>
              <textarea value={form.full_address} onChange={(event) => setForm({ ...form, full_address: event.target.value })} className={inputClass} rows={3} required />
            </label>
            <label className="block">
              <span className={labelClass}>نام گیرنده (اختیاری)</span>
              <input value={form.recipient_name} onChange={(event) => setForm({ ...form, recipient_name: event.target.value })} className={inputClass} />
            </label>
            <label className="block">
              <span className={labelClass}>تلفن گیرنده (اختیاری)</span>
              <input dir="ltr" value={form.recipient_phone} onChange={(event) => setForm({ ...form, recipient_phone: event.target.value })} className={`${inputClass} text-left`} />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={form.is_default} onChange={(event) => setForm({ ...form, is_default: event.target.checked })} className="h-4 w-4" />
            نشانی پیش‌فرض من باشد
          </label>
          <div className="flex gap-3">
            <button type="submit" disabled={busy} className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60">
              {busy ? "…" : "ذخیرهٔ نشانی"}
            </button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-full border border-tart-charcoal/10 px-6 py-3 text-sm font-bold transition hover:bg-white">
              انصراف
            </button>
          </div>
        </form>
      )}

      {editing === null && (
        <button type="button" onClick={startCreate} className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark">
          افزودن نشانی جدید
        </button>
      )}
    </div>
  );
}
