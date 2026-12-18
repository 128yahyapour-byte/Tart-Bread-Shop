"use client";

import { useEffect, useMemo, useState } from "react";
import { faNumber, formatToman } from "@/lib/money";
import { formatJalali } from "@/lib/jalali";
import {
  DISCOUNT_BATCH_MAX_COUNT,
  DISCOUNT_PREFIX_MAX_LENGTH,
  DISCOUNT_RANDOM_MAX_LENGTH,
  DISCOUNT_RANDOM_MIN_LENGTH,
  discountScheduleState,
  discountValueLabel,
  groupDiscountCodes,
  isValidDiscountPrefix,
  normalizeDiscountPrefix,
  tehranDateTimeInputValue,
  tehranDateTimeToISO,
  type DiscountCodeRecord,
  type DiscountGroup
} from "@/lib/discount-campaigns";
import type { DiscountCategory, DiscountProduct } from "@/lib/discount-codes";

type Notice = { type: "ok" | "err"; text: string };

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";
const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

const statusTone: Record<string, string> = {
  active: "bg-tart-green/10 text-tart-green",
  scheduled: "bg-tart-gold/15 text-tart-brown",
  expired: "bg-tart-red/10 text-tart-red-dark",
  exhausted: "bg-tart-charcoal/8 text-tart-charcoal",
  inactive: "bg-tart-charcoal/8 text-tart-muted"
};

function parsePositiveInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) return null;
  return value;
}

function csvCell(value: string): string {
  const safe = /^[\t\r\n ]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export default function DiscountCampaignManager({
  initialCodes,
  initialProducts,
  initialCategories,
  initialNow,
  initialError = ""
}: {
  initialCodes: DiscountCodeRecord[];
  initialProducts: DiscountProduct[];
  initialCategories: DiscountCategory[];
  initialNow: number;
  initialError?: string | null;
}) {
  const [codes, setCodes] = useState<DiscountCodeRecord[]>(initialCodes);
  const [products, setProducts] = useState<DiscountProduct[]>(initialProducts);
  const [categories, setCategories] = useState<DiscountCategory[]>(initialCategories);
  const [nowMs, setNowMs] = useState(initialNow);
  const [loadError, setLoadError] = useState(initialError ?? "");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [campaignName, setCampaignName] = useState("");
  const [prefix, setPrefix] = useState("");
  const [count, setCount] = useState("20");
  const [randomLength, setRandomLength] = useState("6");
  const [type, setType] = useState<"percent" | "fixed">("percent");
  const [value, setValue] = useState("10");
  const [maxDiscountAmount, setMaxDiscountAmount] = useState("");
  const [minOrderAmount, setMinOrderAmount] = useState("0");
  const [maxUses, setMaxUses] = useState("");
  const [maxUsesPerCustomer, setMaxUsesPerCustomer] = useState("1");
  const [appliesTo, setAppliesTo] = useState<"all" | "product" | "category">("all");
  const [appliesToIds, setAppliesToIds] = useState<string[]>([]);
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);
  const [newCustomersOnly, setNewCustomersOnly] = useState(false);
  const [vipOnly, setVipOnly] = useState(false);
  const [startsAt, setStartsAt] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [previewCodes, setPreviewCodes] = useState<string[]>([]);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, { startsAt: string; expiresAt: string }>>({});
  const [savingScheduleKey, setSavingScheduleKey] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setNowMs(Date.now());
  }, [codes]);

  const groups: DiscountGroup[] = useMemo(() => groupDiscountCodes(codes), [codes]);

  async function refreshCodes() {
    setRefreshing(true);
    setLoadError("");
    try {
      const response = await fetch("/api/admin/discounts", { cache: "no-store" });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.message ?? "خواندن کدهای تخفیف انجام نشد؛ دوباره تلاش کنید.");
      }
      setCodes((result.codes ?? []) as DiscountCodeRecord[]);
      if (Array.isArray(result.products)) setProducts(result.products as DiscountProduct[]);
      if (Array.isArray(result.categories)) setCategories(result.categories as DiscountCategory[]);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "خواندن کدهای تخفیف انجام نشد؛ دوباره تلاش کنید.");
    } finally {
      setRefreshing(false);
    }
  }

  function clearPreview() {
    setPreviewCodes([]);
  }

  async function preview() {
    if (previewBusy) return;
    setNotice(null);
    const prefixValue = normalizeDiscountPrefix(prefix);
    if (!isValidDiscountPrefix(prefixValue)) {
      setNotice({ type: "err", text: "پیشوند را وارد کنید؛ فقط حرف انگلیسی، رقم، - یا _ تا ۲۰ نویسه." });
      return;
    }
    const countValue = parsePositiveInt(count);
    if (countValue === null || countValue < 1 || countValue > DISCOUNT_BATCH_MAX_COUNT) {
      setNotice({ type: "err", text: "تعداد کدها باید عدد صحیح بین ۱ تا ۲۰۰ باشد." });
      return;
    }
    const lengthValue = parsePositiveInt(randomLength);
    if (
      lengthValue === null ||
      lengthValue < DISCOUNT_RANDOM_MIN_LENGTH ||
      lengthValue > DISCOUNT_RANDOM_MAX_LENGTH
    ) {
      setNotice({ type: "err", text: "طول بخش تصادفی باید عدد صحیح بین ۴ تا ۱۲ باشد." });
      return;
    }
    if (prefixValue.length + lengthValue > 50) {
      setNotice({ type: "err", text: "پیشوند و طول کد با هم بیش از ۵۰ نویسه می‌شود." });
      return;
    }

    setPreviewBusy(true);
    try {
      const response = await fetch("/api/admin/discounts/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefix: prefixValue, count: countValue, length: lengthValue })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.message ?? "ساخت پیش‌نمایش کدها انجام نشد؛ دوباره تلاش کنید.");
      }
      setPrefix(prefixValue);
      setPreviewCodes((result.codes ?? []) as string[]);
      setNotice({ type: "ok", text: `${faNumber((result.codes ?? []).length)} کد پیش‌نمایش ساخته شد.` });
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ساخت پیش‌نمایش کدها انجام نشد؛ دوباره تلاش کنید." });
    } finally {
      setPreviewBusy(false);
    }
  }

  async function copyPreviewCodes() {
    if (!previewCodes.length) return;
    try {
      await navigator.clipboard.writeText(previewCodes.join("\n"));
      setNotice({ type: "ok", text: "کدهای پیش‌نمایش کپی شد." });
    } catch {
      setNotice({ type: "err", text: "کپی خودکار انجام نشد؛ متن کدها را دستی انتخاب کنید." });
    }
  }

  function exportPreviewCodes() {
    if (!previewCodes.length) return;
    const rows = [["کد تخفیف"], ...previewCodes.map((code) => [code])];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${(campaignName.trim() || "discount-campaign").replace(/[^\w\u0600-\u06FF-]+/g, "-")}-codes.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  async function createBatch() {
    if (createBusy) return;
    setNotice(null);
    const name = campaignName.trim();
    if (name.length < 2) {
      setNotice({ type: "err", text: "نام کمپین را وارد کنید." });
      return;
    }
    const prefixValue = normalizeDiscountPrefix(prefix);
    if (!isValidDiscountPrefix(prefixValue)) {
      setNotice({ type: "err", text: "پیشوند را وارد کنید؛ فقط حرف انگلیسی، رقم، - یا _ تا ۲۰ نویسه." });
      return;
    }
    const countValue = parsePositiveInt(count);
    if (countValue === null || countValue < 1 || countValue > DISCOUNT_BATCH_MAX_COUNT) {
      setNotice({ type: "err", text: "تعداد کدها باید عدد صحیح بین ۱ تا ۲۰۰ باشد." });
      return;
    }
    const lengthValue = parsePositiveInt(randomLength);
    if (
      lengthValue === null ||
      lengthValue < DISCOUNT_RANDOM_MIN_LENGTH ||
      lengthValue > DISCOUNT_RANDOM_MAX_LENGTH
    ) {
      setNotice({ type: "err", text: "طول بخش تصادفی باید عدد صحیح بین ۴ تا ۱۲ باشد." });
      return;
    }
    if (!previewCodes.length || previewCodes.length !== countValue) {
      setNotice({ type: "err", text: "اول پیش‌نمایش کدها را بگیرید." });
      return;
    }
    const valueNumber = parsePositiveInt(value);
    if (valueNumber === null || valueNumber < 1) {
      setNotice({ type: "err", text: "مقدار تخفیف باید عدد صحیح و دست‌کم ۱ باشد." });
      return;
    }
    if (type === "percent" && valueNumber > 100) {
      setNotice({ type: "err", text: "درصد تخفیف باید بین ۱ تا ۱۰۰ باشد." });
      return;
    }
    const maxDiscount = maxDiscountAmount.trim() ? parsePositiveInt(maxDiscountAmount) : null;
    if (maxDiscountAmount.trim() && (maxDiscount === null || maxDiscount < 1)) {
      setNotice({ type: "err", text: "سقف تخفیف باید عدد صحیح و دست‌کم ۱ باشد." });
      return;
    }
    const minOrder = parsePositiveInt(minOrderAmount);
    if (minOrder === null) {
      setNotice({ type: "err", text: "حداقل مبلغ سفارش باید عدد صحیح باشد." });
      return;
    }
    const maxUsesNumber = maxUses.trim() ? parsePositiveInt(maxUses) : null;
    if (maxUses.trim() && (maxUsesNumber === null || maxUsesNumber < 1)) {
      setNotice({ type: "err", text: "سقف کل استفاده باید عدد صحیح و دست‌کم ۱ باشد." });
      return;
    }
    const perCustomer = parsePositiveInt(maxUsesPerCustomer);
    if (perCustomer === null || perCustomer < 1) {
      setNotice({ type: "err", text: "سقف استفادهٔ هر مشتری باید عدد صحیح و دست‌کم ۱ باشد." });
      return;
    }
    if (appliesTo !== "all" && !appliesToIds.length) {
      setNotice({ type: "err", text: appliesTo === "product" ? "حداقل یک محصول را انتخاب کنید." : "حداقل یک دسته را انتخاب کنید." });
      return;
    }
    const startsIso = startsAt.trim() ? tehranDateTimeToISO(startsAt) : null;
    if (startsAt.trim() && !startsIso) {
      setNotice({ type: "err", text: "زمان شروع معتبر نیست." });
      return;
    }
    const expiresIso = expiresAt.trim() ? tehranDateTimeToISO(expiresAt) : null;
    if (expiresAt.trim() && !expiresIso) {
      setNotice({ type: "err", text: "زمان پایان معتبر نیست." });
      return;
    }
    if (startsIso && expiresIso && new Date(expiresIso).getTime() <= new Date(startsIso).getTime()) {
      setNotice({ type: "err", text: "زمان پایان باید بعد از زمان شروع باشد." });
      return;
    }

    setCreateBusy(true);
    try {
      const response = await fetch("/api/admin/discounts/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          campaignName: name,
          prefix: prefixValue,
          count: countValue,
          length: lengthValue,
          codes: previewCodes,
          type,
          value: valueNumber,
          maxDiscountAmount: maxDiscount,
          minOrderAmount: minOrder,
          maxUses: maxUsesNumber,
          maxUsesPerCustomer: perCustomer,
          appliesTo,
          appliesToIds,
          firstOrderOnly,
          newCustomersOnly,
          vipOnly,
          startsAt: startsIso,
          expiresAt: expiresIso
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.message ?? "ساخت دستهٔ کدهای تخفیف انجام نشد؛ دوباره تلاش کنید.");
      }
      setNotice({ type: "ok", text: result.message ?? "دستهٔ کدهای تخفیف ساخته شد." });
      await refreshCodes();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ساخت دستهٔ کدهای تخفیف انجام نشد؛ دوباره تلاش کنید." });
    } finally {
      setCreateBusy(false);
    }
  }

  function scheduleValue(group: DiscountGroup): { startsAt: string; expiresAt: string } {
    return scheduleDrafts[group.key] ?? {
      startsAt: tehranDateTimeInputValue(group.representative.starts_at),
      expiresAt: tehranDateTimeInputValue(group.representative.expires_at)
    };
  }

  async function saveSchedule(group: DiscountGroup) {
    if (savingScheduleKey) return;
    setNotice(null);
    const draft = scheduleValue(group);
    const startsIso = draft.startsAt.trim() ? tehranDateTimeToISO(draft.startsAt) : null;
    if (draft.startsAt.trim() && !startsIso) {
      setNotice({ type: "err", text: "زمان شروع معتبر نیست." });
      return;
    }
    const expiresIso = draft.expiresAt.trim() ? tehranDateTimeToISO(draft.expiresAt) : null;
    if (draft.expiresAt.trim() && !expiresIso) {
      setNotice({ type: "err", text: "زمان پایان معتبر نیست." });
      return;
    }
    if (startsIso && expiresIso && new Date(expiresIso).getTime() <= new Date(startsIso).getTime()) {
      setNotice({ type: "err", text: "زمان پایان باید بعد از زمان شروع باشد." });
      return;
    }

    setSavingScheduleKey(group.key);
    try {
      const response = await fetch("/api/admin/discounts/schedule", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target: group.isCampaign ? "campaign" : "code",
          campaignName: group.isCampaign ? group.name : "",
          codeId: group.isCampaign ? "" : group.representative.id,
          startsAt: startsIso,
          expiresAt: expiresIso
        })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        throw new Error(result?.message ?? "ذخیرهٔ زمان‌بندی انجام نشد؛ دوباره تلاش کنید.");
      }
      setNotice({ type: "ok", text: result.message ?? "زمان‌بندی ذخیره شد." });
      setScheduleDrafts((current) => {
        const next = { ...current };
        delete next[group.key];
        return next;
      });
      await refreshCodes();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ذخیرهٔ زمان‌بندی انجام نشد؛ دوباره تلاش کنید." });
    } finally {
      setSavingScheduleKey(null);
    }
  }

  function toggleTarget(id: string) {
    setAppliesToIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  }

  const targets = appliesTo === "product" ? products : appliesTo === "category" ? categories : [];

  return (
    <section className="space-y-5" aria-labelledby="discount-campaign-title">
      <div className="rounded-2xl border border-tart-charcoal/8 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">ساخت گروهی</p>
            <h2 id="discount-campaign-title" className="mt-1 text-xl font-extrabold">کمپین و کدهای گروهی تخفیف</h2>
            <p className="mt-1 text-sm leading-6 text-tart-muted">
              چند کد یکتا برای یک کمپین با پیشوند، تعداد و طول تصادفی بسازید؛ همه با نوع، مقدار، سقف‌ها و بازهٔ زمانی یکسان.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshCodes()}
            disabled={refreshing}
            className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red disabled:opacity-50"
          >
            {refreshing ? "در حال تازه‌سازی…" : "تازه‌سازی فهرست"}
          </button>
        </div>

        {loadError && (
          <p role="alert" className="mt-4 rounded-xl border border-tart-red/20 bg-tart-red/5 p-3 text-xs leading-6 text-tart-red-dark">
            {loadError}
          </p>
        )}

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className={labelClass}>نام کمپین</span>
            <input value={campaignName} onChange={(event) => setCampaignName(event.target.value)} className={inputClass} placeholder="مثلاً تخفیف شب یلدا" maxLength={255} />
          </label>
          <label className="block">
            <span className={labelClass}>پیشوند کد</span>
            <input
              dir="ltr"
              value={prefix}
              onChange={(event) => { setPrefix(event.target.value.toUpperCase()); clearPreview(); }}
              className={`${inputClass} text-left font-latin`}
              placeholder="YALDA"
              maxLength={DISCOUNT_PREFIX_MAX_LENGTH}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className={labelClass}>تعداد کدها</span>
              <input
                type="number"
                min={1}
                max={DISCOUNT_BATCH_MAX_COUNT}
                dir="ltr"
                value={count}
                onChange={(event) => { setCount(event.target.value); clearPreview(); }}
                className={`${inputClass} text-left font-nums`}
              />
            </label>
            <label className="block">
              <span className={labelClass}>طول تصادفی</span>
              <input
                type="number"
                min={DISCOUNT_RANDOM_MIN_LENGTH}
                max={DISCOUNT_RANDOM_MAX_LENGTH}
                dir="ltr"
                value={randomLength}
                onChange={(event) => { setRandomLength(event.target.value); clearPreview(); }}
                className={`${inputClass} text-left font-nums`}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className={labelClass}>نوع تخفیف</span>
              <select value={type} onChange={(event) => setType(event.target.value === "fixed" ? "fixed" : "percent")} className={inputClass}>
                <option value="percent">درصدی</option>
                <option value="fixed">مبلغ ثابت</option>
              </select>
            </label>
            <label className="block">
              <span className={labelClass}>{type === "percent" ? "درصد تخفیف" : "مبلغ تخفیف (تومان)"}</span>
              <input
                type="number"
                min={1}
                dir="ltr"
                value={value}
                onChange={(event) => setValue(event.target.value)}
                className={`${inputClass} text-left font-nums`}
              />
            </label>
          </div>
          <label className="block">
            <span className={labelClass}>سقف تخفیف (اختیاری — تومان)</span>
            <input type="number" min={1} dir="ltr" value={maxDiscountAmount} onChange={(event) => setMaxDiscountAmount(event.target.value)} className={`${inputClass} text-left font-nums`} placeholder="بدون سقف" />
          </label>
          <label className="block">
            <span className={labelClass}>حداقل مبلغ سفارش (تومان)</span>
            <input type="number" min={0} dir="ltr" value={minOrderAmount} onChange={(event) => setMinOrderAmount(event.target.value)} className={`${inputClass} text-left font-nums`} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className={labelClass}>سقف کل استفاده (خالی = نامحدود)</span>
              <input type="number" min={1} dir="ltr" value={maxUses} onChange={(event) => setMaxUses(event.target.value)} className={`${inputClass} text-left font-nums`} placeholder="نامحدود" />
            </label>
            <label className="block">
              <span className={labelClass}>سقف هر مشتری</span>
              <input type="number" min={1} dir="ltr" value={maxUsesPerCustomer} onChange={(event) => setMaxUsesPerCustomer(event.target.value)} className={`${inputClass} text-left font-nums`} />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className={labelClass}>شروع (به وقت تهران — اختیاری)</span>
              <input type="datetime-local" dir="ltr" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className={`${inputClass} text-left`} />
            </label>
            <label className="block">
              <span className={labelClass}>پایان (به وقت تهران — اختیاری)</span>
              <input type="datetime-local" dir="ltr" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} className={`${inputClass} text-left`} />
            </label>
          </div>
          <label className="block">
            <span className={labelClass}>محدودهٔ اعتبار</span>
            <select value={appliesTo} onChange={(event) => { setAppliesTo(event.target.value as "all" | "product" | "category"); setAppliesToIds([]); }} className={inputClass}>
              <option value="all">همهٔ محصولات</option>
              <option value="product">محصول‌های انتخابی</option>
              <option value="category">دسته‌های انتخابی</option>
            </select>
          </label>
        </div>

        {appliesTo !== "all" && (
          <fieldset className="mt-4 rounded-xl bg-tart-cream p-3">
            <legend className="px-1 text-xs font-bold text-tart-brown">
              {appliesTo === "product" ? "انتخاب محصول‌ها" : "انتخاب دسته‌ها"}
            </legend>
            <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto">
              {targets.map((target) => (
                <label key={target.id} className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold ${appliesToIds.includes(target.id) ? "border-tart-red/30 bg-white text-tart-red-dark" : "border-tart-charcoal/10 bg-white/60"}`}>
                  <input type="checkbox" checked={appliesToIds.includes(target.id)} onChange={() => toggleTarget(target.id)} className="accent-[#d92626]" />
                  {target.name}
                </label>
              ))}
              {targets.length === 0 && <span className="text-xs text-tart-muted">موردی برای انتخاب نیست.</span>}
            </div>
          </fieldset>
        )}

        <div className="mt-4 flex flex-wrap gap-3 text-xs font-bold">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={firstOrderOnly} onChange={(event) => setFirstOrderOnly(event.target.checked)} className="h-4 w-4" />
            فقط اولین سفارش
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={newCustomersOnly} onChange={(event) => setNewCustomersOnly(event.target.checked)} className="h-4 w-4" />
            فقط مشتریان جدید
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={vipOnly} onChange={(event) => setVipOnly(event.target.checked)} className="h-4 w-4" />
            فقط مشتریان ویژه
          </label>
        </div>

        {notice && (
          <p role={notice.type === "err" ? "alert" : "status"} className={`mt-4 rounded-xl px-4 py-3 text-sm leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
            {notice.text}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void preview()}
            disabled={previewBusy}
            className="rounded-full border border-tart-red bg-white px-5 py-2.5 text-xs font-bold text-tart-red transition hover:bg-tart-red/8 disabled:opacity-50"
          >
            {previewBusy ? "در حال ساخت…" : "پیش‌نمایش کدها"}
          </button>
          <button
            type="button"
            onClick={() => void createBatch()}
            disabled={createBusy || previewCodes.length === 0}
            className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {createBusy ? "در حال ساخت دسته…" : "ساخت دستهٔ کدها"}
          </button>
        </div>

        {previewCodes.length > 0 && (
          <div className="mt-4 rounded-xl border border-tart-gold/30 bg-tart-gold/10 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong className="text-xs">پیش‌نمایش {faNumber(previewCodes.length)} کد</strong>
              <div className="flex gap-2">
                <button type="button" onClick={() => void copyPreviewCodes()} className="rounded-full border border-tart-charcoal/10 bg-white px-3 py-1.5 text-[10px] font-bold">کپی کدها</button>
                <button type="button" onClick={exportPreviewCodes} className="rounded-full border border-tart-charcoal/10 bg-white px-3 py-1.5 text-[10px] font-bold">خروجی CSV</button>
              </div>
            </div>
            <div className="mt-3 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
              {previewCodes.map((code) => (
                <span key={code} dir="ltr" className="rounded-lg border border-tart-gold/40 bg-white px-2.5 py-1 font-latin font-nums text-[11px] text-tart-charcoal">
                  {code}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">کدهای ساخته‌شده</p>
            <h2 className="mt-1 text-xl font-extrabold">کمپین‌ها و کدها</h2>
            <p className="mt-1 text-sm text-tart-muted">کدهای هر کمپین زیر نام همان کمپین گروه شده‌اند؛ زمان‌بندی از وقت تهران پیروی می‌کند.</p>
          </div>
          <span className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold text-tart-muted">
            {faNumber(groups.length)} گروه · {faNumber(codes.length)} کد
          </span>
        </div>

        {groups.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white p-8 text-center text-sm leading-7 text-tart-muted">
            هنوز کد تخفیفی ساخته نشده است؛ از فرم بالا یک دستهٔ کمپین بسازید.
          </p>
        ) : (
          groups.map((group) => {
            const state = discountScheduleState(group.representative, nowMs);
            const draft = scheduleValue(group);
            const saving = savingScheduleKey === group.key;
            const representative = group.representative;
            return (
              <article key={group.key} className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold">{group.name}</h3>
                      <span className="rounded-full bg-tart-charcoal/6 px-2.5 py-0.5 text-[10px] font-bold text-tart-muted">
                        {group.isCampaign ? "کمپین" : "کد تکی"}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusTone[state.key] ?? "bg-tart-charcoal/6 text-tart-muted"}`}>
                        {state.label}
                      </span>
                      {state.countdown && (
                        <span className="font-nums text-[10px] text-tart-muted">{state.countdown}</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-tart-muted">
                      {faNumber(group.codes.length)} کد · {discountValueLabel(representative.type, representative.value, representative.max_discount_amount)}
                    </p>
                  </div>
                  <span className="text-[10px] text-tart-muted">ساخته‌شده {formatJalali(group.createdAt, true)}</span>
                </div>

                <div className="mt-3 rounded-xl bg-tart-cream p-3">
                  <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <label className="block">
                      <span className="mb-1.5 block text-[11px] font-bold text-tart-brown">شروع (وقت تهران)</span>
                      <input
                        type="datetime-local"
                        dir="ltr"
                        value={draft.startsAt}
                        onChange={(event) => setScheduleDrafts((current) => ({ ...current, [group.key]: { ...draft, startsAt: event.target.value } }))}
                        className="w-full rounded-lg border border-tart-charcoal/10 bg-white px-3 py-2 text-left text-xs"
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1.5 block text-[11px] font-bold text-tart-brown">پایان (وقت تهران)</span>
                      <input
                        type="datetime-local"
                        dir="ltr"
                        value={draft.expiresAt}
                        onChange={(event) => setScheduleDrafts((current) => ({ ...current, [group.key]: { ...draft, expiresAt: event.target.value } }))}
                        className="w-full rounded-lg border border-tart-charcoal/10 bg-white px-3 py-2 text-left text-xs"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void saveSchedule(group)}
                      disabled={saving}
                      className="rounded-full bg-tart-charcoal px-4 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red disabled:opacity-50"
                    >
                      {saving ? "ذخیره…" : "ذخیرهٔ زمان‌بندی"}
                    </button>
                  </div>
                  <p className="mt-2 text-[10px] leading-5 text-tart-muted">
                    خالی‌بودن هر خانه یعنی بدون مرز؛ کد {group.isCampaign ? "های این کمپین" : "فقط همین کد"} بر اساس ساعت تهران خودکار فعال یا غیرفعال می‌شود.
                  </p>
                </div>

                <div className="mt-3 flex max-h-52 flex-wrap gap-2 overflow-y-auto">
                  {group.codes.map((code) => (
                    <span key={code.id} dir="ltr" className="rounded-lg border border-tart-charcoal/8 bg-white px-2.5 py-1.5 font-latin font-nums text-[11px] text-tart-charcoal">
                      {code.code}
                      <span className="mr-2 text-[10px] text-tart-muted">
                        {faNumber(code.used_count ?? 0)}/{code.max_uses ? faNumber(code.max_uses) : "∞"}
                      </span>
                    </span>
                  ))}
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
