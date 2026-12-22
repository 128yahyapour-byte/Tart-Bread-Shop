"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { faNumber } from "@/lib/money";
import ProductQuickEditRow from "@/components/admin/ProductQuickEditRow";

type BulkRow = {
  product: any;
  usedToday: number;
};

const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
const arabicDigits = "٠١٢٣٤٥٦٧٨٩";

function toAsciiDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String(persianDigits.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String(arabicDigits.indexOf(digit)))
    .trim();
}

function parseWholeNumber(value: string): number | null {
  const normalized = toAsciiDigits(value);
  if (!/^\d+$/.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/** جدول محصولات با انتخاب چندتایی و تغییر دسته‌ای قیمت، سقف موجودی روزانه و وضعیت */
export default function ProductsBulkTable({ rows }: { rows: BulkRow[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [changePrice, setChangePrice] = useState(false);
  const [price, setPrice] = useState("");
  const [changeStock, setChangeStock] = useState(false);
  const [dailyStock, setDailyStock] = useState("");
  const [activeChange, setActiveChange] = useState<"" | "active" | "inactive">("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.product.id));
  const someSelected = selected.size > 0 && !allSelected;

  useEffect(() => {
    const ids = new Set(rows.map((row) => row.product.id));
    setSelected((current) => {
      const next = new Set([...current].filter((id) => ids.has(id)));
      return next.size === current.size ? current : next;
    });
  }, [rows]);

  useEffect(() => {
    if (selectAllRef.current) selectAllRef.current.indeterminate = someSelected;
  }, [someSelected]);

  const selectedCount = useMemo(
    () => [...selected].filter((id) => rows.some((row) => row.product.id === id)).length,
    [selected, rows]
  );

  function toggle(id: string, checked: boolean) {
    setNotice(null);
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function toggleAll(checked: boolean) {
    setNotice(null);
    setSelected(checked ? new Set(rows.map((row) => row.product.id)) : new Set());
  }

  function resetBulkForm() {
    setChangePrice(false);
    setPrice("");
    setChangeStock(false);
    setDailyStock("");
    setActiveChange("");
  }

  async function saveBulk() {
    if (busy) return;
    setNotice(null);
    const ids = [...selected].filter((id) => rows.some((row) => row.product.id === id));
    if (ids.length === 0) {
      setNotice({ type: "err", text: "دست‌کم یک محصول را انتخاب کنید." });
      return;
    }
    if (!changePrice && !changeStock && activeChange === "") {
      setNotice({ type: "err", text: "دست‌کم یکی از قیمت، سقف موجودی روزانه یا وضعیت فعال را برای تغییر انتخاب کنید." });
      return;
    }

    const payload: Record<string, unknown> = { ids };
    const changesLabel: string[] = [];

    if (changePrice) {
      const parsedPrice = parseWholeNumber(price);
      if (parsedPrice === null) {
        setNotice({ type: "err", text: "قیمت باید عدد صحیح صفر یا بیشتر باشد؛ صفر یعنی قیمت روز." });
        return;
      }
      if (parsedPrice > 1_000_000_000_000) {
        setNotice({ type: "err", text: "قیمت بیش از حد مجاز است." });
        return;
      }
      payload.price = parsedPrice;
      changesLabel.push("قیمت");
    }

    if (changeStock) {
      const parsedStock = parseWholeNumber(dailyStock);
      if (parsedStock === null) {
        setNotice({ type: "err", text: "سقف موجودی روزانه باید عدد صحیح صفر یا بیشتر باشد؛ صفر یعنی نامحدود." });
        return;
      }
      if (parsedStock > 1_000_000) {
        setNotice({ type: "err", text: "سقف موجودی روزانه بیش از حد مجاز است." });
        return;
      }
      payload.dailyStock = parsedStock;
      changesLabel.push("سقف موجودی روزانه");
    }

    if (activeChange !== "") {
      payload.isActive = activeChange === "active";
      changesLabel.push("وضعیت فعال");
    }

    if (!(await confirmAction(`تغییر ${changesLabel.join("، ")} برای ${faNumber(ids.length)} محصول به‌صورت دسته‌ای ذخیره شود؟`))) return;

    setBusy(true);
    try {
      const response = await fetch("/api/admin/products/bulk", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setNotice({ type: "err", text: result?.message ?? "تغییر دسته‌ای محصولات انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      setNotice({ type: "ok", text: result.message ?? "تغییر دسته‌ای محصولات ذخیره شد." });
      setSelected(new Set());
      resetBulkForm();
      router.refresh();
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-sm";

  return (
    <div className="space-y-3">
      {notice && (
        <p
          role={notice.type === "err" ? "alert" : "status"}
          aria-live="polite"
          className={`rounded-2xl px-4 py-3 text-sm leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
        >
          {notice.text}
        </p>
      )}

      {selectedCount > 0 && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void saveBulk();
          }}
          className="rounded-2xl border border-tart-red/15 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
          aria-label="تغییر دسته‌ای محصولات انتخاب‌شده"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold">
              تغییر دسته‌ای {faNumber(selectedCount)} محصول انتخاب‌شده
            </h2>
            <button
              type="button"
              onClick={() => {
                setSelected(new Set());
                setNotice(null);
              }}
              className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
            >
              پاک کردن انتخاب
            </button>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <fieldset className="rounded-xl border border-tart-charcoal/8 p-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={changePrice}
                  onChange={(event) => {
                    setChangePrice(event.target.checked);
                    setNotice(null);
                  }}
                  className="h-4 w-4"
                />
                تغییر قیمت (تومان)
              </label>
              {changePrice && (
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder="مثلاً 45000 · ۰ = قیمت روز"
                  aria-label="قیمت تازه برای محصول‌های انتخابی به تومان"
                  className={`${inputClass} mt-2 text-left font-nums`}
                />
              )}
            </fieldset>

            <fieldset className="rounded-xl border border-tart-charcoal/8 p-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={changeStock}
                  onChange={(event) => {
                    setChangeStock(event.target.checked);
                    setNotice(null);
                  }}
                  className="h-4 w-4"
                />
                تغییر سقف موجودی روزانه
              </label>
              {changeStock && (
                <input
                  type="text"
                  inputMode="numeric"
                  dir="ltr"
                  value={dailyStock}
                  onChange={(event) => setDailyStock(event.target.value)}
                  placeholder="مثلاً 50 · ۰ = نامحدود"
                  aria-label="سقف موجودی روزانهٔ تازه برای محصول‌های انتخابی"
                  className={`${inputClass} mt-2 text-left font-nums`}
                />
              )}
            </fieldset>

            <label className="block rounded-xl border border-tart-charcoal/8 p-3">
              <span className="mb-1.5 block text-xs font-bold">تغییر وضعیت فعال/غیرفعال</span>
              <select
                value={activeChange}
                onChange={(event) => {
                  setActiveChange(event.target.value as "" | "active" | "inactive");
                  setNotice(null);
                }}
                className={inputClass}
              >
                <option value="">بدون تغییر</option>
                <option value="active">فعال شوند</option>
                <option value="inactive">غیرفعال شوند</option>
              </select>
            </label>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="mt-4 rounded-full bg-tart-red px-6 py-2.5 text-xs font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-50"
          >
            {busy ? "در حال ذخیره…" : "ذخیرهٔ تغییر دسته‌ای"}
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <table className="w-full min-w-[960px] text-sm">
          <thead>
            <tr className="border-b border-tart-charcoal/8 text-xs text-tart-muted">
              <th className="p-3 text-right font-bold">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  checked={allSelected}
                  onChange={(event) => toggleAll(event.target.checked)}
                  aria-label="انتخاب همهٔ محصولات این صفحه برای تغییر دسته‌ای"
                  className="h-4 w-4 accent-[#d92626]"
                />
              </th>
              <th className="p-3 text-right font-bold">نام</th>
              <th className="p-3 text-right font-bold">دسته</th>
              <th className="p-3 text-right font-bold">قیمت</th>
              <th className="p-3 text-right font-bold">موجودی روز</th>
              <th className="p-3 text-right font-bold">وضعیت</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <ProductQuickEditRow
                key={row.product.id}
                product={row.product}
                usedToday={row.usedToday}
                selected={selected.has(row.product.id)}
                onSelectChange={(checked) => toggle(row.product.id, checked)}
              />
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-sm text-tart-muted">محصولی با این فیلترها پیدا نشد.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
