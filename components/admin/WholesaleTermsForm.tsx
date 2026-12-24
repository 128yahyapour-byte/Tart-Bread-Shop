"use client";

import { useState } from "react";
import { WHOLESALE_METHOD_LABELS, WHOLESALE_PAYMENT_METHODS, type WholesalePaymentMethod } from "@/lib/wholesale";
import { showAdminToast } from "@/components/admin/AdminToast";
import { useLiveData } from "@/components/admin/AdminLive";

export default function WholesaleTermsForm({
  customerId,
  initialTerms
}: {
  customerId: string;
  initialTerms: {
    is_active: boolean;
    payment_methods: WholesalePaymentMethod[];
    credit_limit: number;
    payment_due_days: number;
  } | null;
}) {
  const [active, setActive] = useLiveData(Boolean(initialTerms?.is_active));
  const [methods, setMethods] = useLiveData<WholesalePaymentMethod[]>(initialTerms?.payment_methods ?? ["card_to_card"]);
  const [creditLimit, setCreditLimit] = useLiveData(String(initialTerms?.credit_limit ?? 0));
  const [dueDays, setDueDays] = useLiveData(String(initialTerms?.payment_due_days ?? 14));
  const [busy, setBusy] = useState(false);

  function toggleMethod(method: WholesalePaymentMethod) {
    setMethods((current) => current.includes(method) ? current.filter((item) => item !== method) : [...current, method]);
  }

  async function save() {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/customers/${customerId}/wholesale-terms`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: active,
          paymentMethods: methods,
          creditLimit: Number(creditLimit),
          paymentDueDays: Number(dueDays)
        })
      });
      const result = await response.json();
      showAdminToast(response.ok && result.ok ? "ok" : "err", result.message ?? "ذخیره انجام نشد.");
    } catch {
      showAdminToast("err", "ارتباط با سرور برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";

  return (
    <section className="rounded-2xl border border-tart-gold/35 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]" aria-labelledby="wholesale-terms-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="wholesale-terms-title" className="text-base font-extrabold">شرایط خریدار عمده</h2>
          <p className="mt-1 max-w-xl text-xs leading-6 text-tart-muted">فعال‌کردن این بخش، صورت‌حساب‌های عمده را به حساب مشتری وصل می‌کند. فاکتورهای قبلی پس از غیرفعال‌سازی هم برای تسویه در دسترس می‌مانند.</p>
        </div>
        <label className="flex items-center gap-2 rounded-full bg-tart-cream px-3 py-2 text-xs font-bold">
          <input type="checkbox" checked={active} onChange={(event) => setActive(event.target.checked)} className="h-4 w-4 accent-[#d92626]" />
          خریدار عمده فعال
        </label>
      </div>

      <fieldset className="mt-5">
        <legend className="mb-2 text-xs font-bold">روش‌های مجاز پرداخت</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {WHOLESALE_PAYMENT_METHODS.map((method) => (
            <label key={method} className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs ${methods.includes(method) ? "border-tart-red/45 bg-tart-red/5" : "border-tart-charcoal/10"}`}>
              <input type="checkbox" checked={methods.includes(method)} onChange={() => toggleMethod(method)} className="h-4 w-4 accent-[#d92626]" />
              {WHOLESALE_METHOD_LABELS[method]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold">سقف اعتبار (تومان)</span>
          <input type="number" min="0" step="1000" dir="ltr" inputMode="numeric" value={creditLimit} onChange={(event) => setCreditLimit(event.target.value)} className={`${inputClass} text-left font-nums`} />
          <small className="mt-1 block text-[10px] leading-5 text-tart-muted">
            اگر ماندهٔ پرداخت‌نشدهٔ اعتباری خریدار به‌اضافهٔ این سفارش از سقف بگذرد، سفارش اعتباری روی سرور رد می‌شود.
          </small>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold">مهلت پرداخت (روز)</span>
          <input type="number" min="0" max="180" step="1" dir="ltr" inputMode="numeric" value={dueDays} onChange={(event) => setDueDays(event.target.value)} className={`${inputClass} text-left font-nums`} />
          <small className="mt-1 block text-[10px] leading-5 text-tart-muted">
            سررسید هر سفارش اعتباری از همین تعداد روز پس از ثبت سفارش حساب می‌شود و بعد از آن سفارش «سررسید گذشته» می‌شود.
          </small>
        </label>
      </div>

      <button type="button" onClick={() => void save()} disabled={busy || methods.length === 0} className="mt-4 rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50">
        {busy ? "در حال ذخیره…" : "ذخیرهٔ شرایط عمده"}
      </button>
    </section>
  );
}
