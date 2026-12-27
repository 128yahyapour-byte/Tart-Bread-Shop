"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import { showAdminToast, showUndoToast } from "@/components/admin/AdminToast";
import { AdminInlineListSkeleton } from "@/components/admin/AdminSkeleton";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useAdminLiveTick } from "@/components/admin/AdminLive";
import { formatJalali } from "@/lib/jalali";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { faNumber, formatToman } from "@/lib/money";
import { WASTE_REASONS, type WasteEntry } from "@/lib/waste";

export type WasteProduct = { id: string; name: string; price: number };

/* اطلاعات ردیف حذف‌شده که سرور برای دکمهٔ «برگردان» برمی‌گرداند */
type DeletedWasteEntry = {
  id: string;
  waste_date: string;
  product_id: string;
  quantity: number;
  reason: string;
  note: string | null;
  unit_price: number;
  recorded_by: string | null;
  created_at: string;
};

type WasteGroup = {
  key: string;
  product_id: string;
  product_name: string;
  reason: string;
  quantity: number;
  value: number;
  entries: WasteEntry[];
};

const reasonChipClasses: Record<string, string> = {
  سوخته: "bg-tart-red/10 text-tart-red-dark",
  خمیر: "bg-tart-gold/15 text-tart-brown",
  بیات: "bg-tart-charcoal/8 text-tart-muted",
  مرجوعی: "bg-tart-green/10 text-tart-green",
  شکسته: "bg-tart-wheat text-tart-brown"
};

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";
const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

function dateLabel(date: string): string {
  return formatJalali(`${date}T12:00:00+03:30`, true);
}

function tehranTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("fa-IR", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(parsed);
}

function reasonClass(reason: string): string {
  return reasonChipClasses[reason] ?? "bg-tart-charcoal/8 text-tart-muted";
}

export default function WasteManager({
  initialDate,
  products,
  productsError
}: {
  initialDate: string;
  products: WasteProduct[];
  productsError: string | null;
}) {
  const [date, setDate] = useState(initialDate);
  const [entries, setEntries] = useState<WasteEntry[]>([]);
  const [totalPieces, setTotalPieces] = useState(0);
  const [totalValue, setTotalValue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const liveTick = useAdminLiveTick();
  const loadedDate = useRef<string | null>(null);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    const dateChanged = loadedDate.current !== date;
    if (dateChanged) {
      loadedDate.current = date;
      setLoading(true);
      setLoadError("");
      setEntries([]);
      setTotalPieces(0);
      setTotalValue(0);
    }
    fetch(`/api/admin/waste?date=${encodeURIComponent(date)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) {
          throw new Error(result.message ?? "خواندن ضایعات این روز انجام نشد.");
        }
        setEntries((result.entries ?? []) as WasteEntry[]);
        setTotalPieces(Number(result.totalPieces) || 0);
        setTotalValue(Number(result.totalValue) || 0);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "خواندن ضایعات این روز انجام نشد.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, reloadKey, liveTick]);

  const groups = useMemo(() => {
    const map = new Map<string, WasteGroup>();
    for (const entry of entries) {
      const key = `${entry.product_id}|${entry.reason}`;
      const group = map.get(key) ?? {
        key,
        product_id: entry.product_id,
        product_name: entry.product_name,
        reason: entry.reason,
        quantity: 0,
        value: 0,
        entries: []
      };
      group.quantity += entry.quantity;
      group.value += entry.estimated_value;
      group.entries.push(entry);
      map.set(key, group);
    }
    return [...map.values()];
  }, [entries]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    if (!productId) {
      showAdminToast("err", "محصول را انتخاب کنید.");
      return;
    }
    const trimmedQuantity = quantity.trim();
    const qty = Number(trimmedQuantity);
    if (trimmedQuantity === "" || !Number.isFinite(qty) || !Number.isInteger(qty) || qty < 1) {
      showAdminToast("err", "تعداد ضایعات باید عدد صحیح و دست‌کم ۱ باشد.");
      return;
    }
    if (qty > 100000) {
      showAdminToast("err", "تعداد ضایعات بیش از حد مجاز است.");
      return;
    }
    if (!WASTE_REASONS.some((item) => item === reason)) {
      showAdminToast("err", "دلیل ضایعات را انتخاب کنید.");
      return;
    }
    if (note.trim().length > 500) {
      showAdminToast("err", "یادداشت طولانی است؛ حداکثر ۵۰۰ نویسه.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/waste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, productId, quantity: qty, reason, note: note.trim() })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "ثبت ضایعات انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      showAdminToast("ok", result.message ?? "ضایعات ثبت شد.");
      setQuantity("");
      setReason("");
      setNote("");
      setReloadKey((value) => value + 1);
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setSaving(false);
    }
  }

  /* برگرداندن ردیف حذف‌شده با همان شناسه و اطلاعات، از همان مسیر سرور */
  async function restore(entry: DeletedWasteEntry) {
    try {
      const response = await fetch(`/api/admin/waste/${encodeURIComponent(entry.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          waste_date: entry.waste_date,
          product_id: entry.product_id,
          quantity: entry.quantity,
          reason: entry.reason,
          note: entry.note,
          unit_price: entry.unit_price,
          recorded_by: entry.recorded_by,
          created_at: entry.created_at
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "بازگرداندن ردیف ضایعات انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      showAdminToast("ok", result.message ?? "ردیف ضایعات بازگردانده شد.");
      setReloadKey((value) => value + 1);
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    }
  }

  async function remove(entry: WasteEntry) {
    if (removingId) return;
    if (!(await confirmAction(`ردیف ضایعات «${entry.product_name}» حذف شود؟`))) return;
    setRemovingId(entry.id);
    try {
      const response = await fetch(`/api/admin/waste/${encodeURIComponent(entry.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "حذف ردیف ضایعات انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      setReloadKey((value) => value + 1);
      const deleted = result.entry as DeletedWasteEntry | undefined;
      if (deleted) {
        showUndoToast(result.message ?? "ردیف ضایعات حذف شد.", () => restore(deleted));
      } else {
        showAdminToast("ok", result.message ?? "ردیف ضایعات حذف شد.");
      }
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-bold text-tart-red-dark">کنترل دورریز روزانه</p>
        <h1 className="mt-1 text-2xl font-extrabold">نان‌های دورریز</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-tart-muted">
          ضایعات هر روز تهران را ثبت کنید؛ برآورد تومانی از قیمت محصول محاسبه می‌شود و ردیف اشتباه را می‌توانید حذف کنید.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr]">
        <label className="block rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">روز تهران</span>
          <JalaliDatePicker
            value={date}
            onChange={(value) => setDate(value)}
            className={`${inputClass} text-left font-nums`}
            ariaLabel="انتخاب روز ثبت ضایعات"
          />
          <span className="mt-2 block text-[11px] text-tart-muted">{date ? dateLabel(date) : "روز را انتخاب کنید"}</span>
        </label>
        <article className="rounded-2xl border border-tart-red/15 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">تعداد ضایعات</p>
          <p className="mt-2 font-nums text-2xl font-extrabold text-tart-red-dark">
            {faNumber(totalPieces)} <span className="text-sm font-bold">عدد</span>
          </p>
        </article>
        <article className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">برآورد تومانی</p>
          <p className="mt-2 font-nums text-2xl font-extrabold">
            {formatToman(totalValue, false)} <span className="text-sm font-bold">تومان</span>
          </p>
        </article>
      </div>

      {productsError && (
        <p role="alert" className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          {productsError}
        </p>
      )}

      <form id="waste-form" onSubmit={(event) => void save(event)} className="scroll-mt-24 space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <h2 className="text-base font-extrabold">ثبت ضایعات تازه</h2>
        <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
          <label className="block">
            <span className={labelClass}>محصول</span>
            <select
              value={productId}
              onChange={(event) => setProductId(event.target.value)}
              className={inputClass}
              disabled={!products.length}
              required
            >
              <option value="">انتخاب محصول…</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>{product.name}</option>
              ))}
            </select>
            {!products.length && <small className="mt-1 block text-xs text-tart-muted">محصول فعالی برای ثبت ضایعات وجود ندارد.</small>}
          </label>
          <label className="block">
            <span className={labelClass}>تعداد</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              dir="ltr"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className={`${inputClass} text-left font-nums`}
              placeholder="مثلاً ۳"
              required
            />
          </label>
        </div>
        <fieldset>
          <legend className={labelClass}>دلیل</legend>
          <div className="flex flex-wrap gap-2">
            {WASTE_REASONS.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={reason === item}
                onClick={() => setReason(item)}
                className={`rounded-full border px-4 py-2 text-xs font-bold transition ${
                  reason === item
                    ? "border-tart-red bg-tart-red text-white"
                    : "border-tart-charcoal/10 bg-white text-tart-charcoal hover:border-tart-red/40"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className={labelClass}>یادداشت (اختیاری)</span>
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            className={inputClass}
            placeholder="مثلاً: دستهٔ اول تنور"
          />
        </label>
        <button
          type="submit"
          disabled={saving || !products.length}
          className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-50"
        >
          {saving ? "در حال ثبت…" : "ثبت ضایعات"}
        </button>
      </form>

      <section
        className="overflow-hidden rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        aria-labelledby="waste-list-title"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-tart-charcoal/8 p-4">
          <div>
            <h2 id="waste-list-title" className="text-base font-extrabold">ضایعات {date ? dateLabel(date) : "این روز"}</h2>
            <p className="mt-1 text-xs text-tart-muted">گروه‌بندی‌شده بر اساس محصول و دلیل</p>
          </div>
          <span className="rounded-full bg-tart-cream px-3 py-1 text-xs font-bold text-tart-muted">{faNumber(entries.length)} ردیف</span>
        </div>

        {loading ? (
          <div className="p-4">
            <AdminInlineListSkeleton rows={4} />
          </div>
        ) : loadError ? (
          <p role="alert" className="m-4 rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">{loadError}</p>
        ) : entries.length === 0 ? (
          <div className="p-4">
            <AdminEmptyState
              title="برای این روز هنوز ضایعاتی ثبت نشده است."
              description="اگر نانی سوخته، بیات یا مرجوع شده، از فرم بالا ثبت کنید تا در گزارش‌ها بیاید."
              action={{ label: "ثبت ضایعات تازه", href: "#waste-form" }}
            />
          </div>
        ) : (
          <div>
            {groups.map((group) => (
              <div key={group.key} className="border-b border-tart-charcoal/8 last:border-0">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-tart-cream/60 px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm">{group.product_name}</strong>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${reasonClass(group.reason)}`}>{group.reason}</span>
                  </div>
                  <span className="font-nums text-xs text-tart-muted">
                    {faNumber(group.quantity)} عدد · {formatToman(group.value, false)} تومان
                  </span>
                </div>
                <ul className="divide-y divide-tart-charcoal/6">
                  {group.entries.map((entry) => (
                    <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="font-nums">{faNumber(entry.quantity)} عدد</strong>
                          <span className="font-nums text-xs text-tart-muted">{formatToman(entry.estimated_value, false)} تومان</span>
                        </div>
                        {entry.note && <p className="mt-1 text-xs leading-6 text-tart-muted">{entry.note}</p>}
                      </div>
                      <div className="flex items-center gap-3">
                        <time dateTime={entry.created_at} className="font-nums text-xs text-tart-muted">{tehranTime(entry.created_at)}</time>
                        <button
                          type="button"
                          onClick={() => void remove(entry)}
                          disabled={removingId === entry.id}
                          aria-label={`حذف ضایعات ${entry.product_name}`}
                          className="rounded-full border border-tart-red/25 px-3 py-1.5 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/5 disabled:opacity-50"
                        >
                          {removingId === entry.id ? "در حال حذف…" : "حذف"}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
