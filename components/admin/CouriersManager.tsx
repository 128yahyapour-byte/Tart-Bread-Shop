"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

export interface AdminCourier {
  id: string;
  fullName: string;
  phone: string;
  vehicle: string | null;
  isActive: boolean;
}

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";
const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

/** مدیریت پیک‌های موتوری: افزودن، ویرایش و فعال/غیرفعال‌کردن حساب پنل /courier */
export default function CouriersManager({ couriers }: { couriers: AdminCourier[] }) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminCourier | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editVehicle, setEditVehicle] = useState("");

  async function request(url: string, method: "POST" | "PATCH", body: unknown, key: string) {
    setBusy(key);
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "عملیات انجام نشد.");
        return false;
      }
      showAdminToast("ok", result.message ?? "انجام شد.");
      router.refresh();
      return true;
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function addCourier(event: FormEvent) {
    event.preventDefault();
    const ok = await request("/api/admin/couriers", "POST", { fullName, phone, vehicle }, "new");
    if (ok) {
      setFullName("");
      setPhone("");
      setVehicle("");
    }
  }

  function startEdit(courier: AdminCourier) {
    setEditing(courier);
    setEditName(courier.fullName);
    setEditPhone(courier.phone);
    setEditVehicle(courier.vehicle ?? "");
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const ok = await request(
      "/api/admin/couriers",
      "PATCH",
      { id: editing.id, fullName: editName, phone: editPhone, vehicle: editVehicle },
      `edit:${editing.id}`
    );
    if (ok) setEditing(null);
  }

  async function toggleActive(courier: AdminCourier) {
    await request("/api/admin/couriers", "PATCH", { id: courier.id, isActive: !courier.isActive }, `active:${courier.id}`);
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-3 text-base font-extrabold">افزودن پیک موتوری</h2>
        <form id="courier-form" onSubmit={(event) => void addCourier(event)} className="scroll-mt-24 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className={labelClass}>نام و نام خانوادگی</span>
            <input value={fullName} onChange={(event) => setFullName(event.target.value)} className={inputClass} required />
          </label>
          <label className="block">
            <span className={labelClass}>شمارهٔ موبایل (ورود به پنل پیک)</span>
            <input dir="ltr" inputMode="tel" value={phone} onChange={(event) => setPhone(event.target.value)} className={`${inputClass} text-left`} placeholder="0912…" required />
          </label>
          <label className="block">
            <span className={labelClass}>وسیله (اختیاری)</span>
            <input value={vehicle} onChange={(event) => setVehicle(event.target.value)} className={inputClass} placeholder="موتورسیکلت…" />
          </label>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={busy === "new"}
              className="rounded-full bg-tart-red px-6 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50"
            >
              {busy === "new" ? "در حال ذخیره…" : "افزودن پیک"}
            </button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="mb-1 text-base font-extrabold">پیک‌های ثبت‌شده</h2>
        <p className="mb-4 text-xs leading-6 text-tart-muted">
          هر پیک با شمارهٔ موبایل خودش در نشانی <span dir="ltr" className="font-latin">/courier</span> وارد می‌شود و فقط سفارش‌هایی را می‌بیند که از صفحهٔ جزئیات سفارش به او سپرده شده‌اند.
        </p>
        {couriers.length === 0 ? (
          <AdminEmptyState
            title="هنوز پیکی ثبت نشده است."
            description="از فرم بالا اولین پیک موتوری را با شمارهٔ موبایلش اضافه کنید تا بتوانید سفارش‌ها را به او بسپارید."
            action={{ label: "افزودن پیک", href: "#courier-form" }}
          />
        ) : (
          <ul className="space-y-2">
            {couriers.map((courier) => (
              <li key={courier.id} className="rounded-xl border border-tart-charcoal/8 p-3">
                {editing?.id === courier.id ? (
                  <form onSubmit={(event) => void saveEdit(event)} className="grid gap-2 sm:grid-cols-3">
                    <input value={editName} onChange={(event) => setEditName(event.target.value)} className={inputClass} required />
                    <input dir="ltr" value={editPhone} onChange={(event) => setEditPhone(event.target.value)} className={`${inputClass} text-left`} required />
                    <input value={editVehicle} onChange={(event) => setEditVehicle(event.target.value)} className={inputClass} placeholder="وسیله" />
                    <div className="flex gap-2 sm:col-span-3">
                      <button type="submit" disabled={busy === `edit:${courier.id}`} className="rounded-full bg-tart-green px-5 py-2 text-xs font-bold text-white disabled:opacity-50">
                        ذخیره
                      </button>
                      <button type="button" onClick={() => setEditing(null)} className="rounded-full border border-tart-charcoal/12 px-5 py-2 text-xs font-bold">
                        انصراف
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-tart-charcoal">
                        {courier.fullName}
                        {!courier.isActive ? (
                          <span className="mr-2 rounded-full bg-tart-charcoal/8 px-2 py-0.5 text-[10px] font-bold text-tart-muted">غیرفعال</span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-xs text-tart-muted">
                        <a dir="ltr" href={`tel:${courier.phone}`} className="font-nums font-bold text-tart-red-dark">{courier.phone}</a>
                        {courier.vehicle ? ` · ${courier.vehicle}` : ""}
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(courier)}
                        className="rounded-full border border-tart-charcoal/10 px-4 py-2 text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red"
                      >
                        ویرایش
                      </button>
                      <button
                        type="button"
                        onClick={() => void toggleActive(courier)}
                        disabled={busy === `active:${courier.id}`}
                        className={`rounded-full px-4 py-2 text-[11px] font-bold transition disabled:opacity-50 ${
                          courier.isActive
                            ? "border border-tart-red/25 text-tart-red-dark hover:bg-tart-red/5"
                            : "bg-tart-green px-4 py-2 text-white hover:opacity-90"
                        }`}
                      >
                        {courier.isActive ? "غیرفعال‌کردن" : "فعال‌کردن"}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
