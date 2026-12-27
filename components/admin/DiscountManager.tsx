"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import AdminResponsiveTable from "@/components/admin/AdminResponsiveTable";
import { AdminInlineListSkeleton } from "@/components/admin/AdminSkeleton";
import {
  AdminFilterBar,
  AdminPageHeader,
  AdminResultsCount
} from "@/components/admin/AdminPageChrome";
import { showAdminToast } from "@/components/admin/AdminToast";
import { useLiveData } from "@/components/admin/AdminLive";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import AdminPagination from "@/components/admin/AdminPagination";
import { formatJalali } from "@/lib/jalali";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { faNumber, formatToman } from "@/lib/money";
import {
  DISCOUNT_APPLIES_TO,
  DISCOUNT_APPLIES_TO_LABELS,
  DISCOUNT_CODE_PATTERN,
  DISCOUNT_STATUSES,
  DISCOUNT_STATUS_LABELS,
  DISCOUNT_TYPE_LABELS,
  DISCOUNT_TYPES,
  type DiscountAppliesTo,
  type DiscountCategory,
  type DiscountCode,
  type DiscountData,
  type DiscountProduct,
  type DiscountStatus,
  type DiscountSummary,
  type DiscountType
} from "@/lib/discount-codes";

type FormState = {
  code: string;
  title: string;
  description: string;
  type: DiscountType;
  value: string;
  maxDiscountAmount: string;
  minOrderAmount: string;
  maxUses: string;
  maxUsesPerCustomer: string;
  appliesTo: DiscountAppliesTo;
  appliesToIds: string[];
  firstOrderOnly: boolean;
  newCustomersOnly: boolean;
  vipOnly: boolean;
  startsDate: string;
  startsTime: string;
  expiresDate: string;
  expiresTime: string;
  isActive: boolean;
  autoApply: boolean;
  stackable: boolean;
  combineWithPoints: boolean;
  combineWithReferral: boolean;
};

const emptyForm: FormState = {
  code: "",
  title: "",
  description: "",
  type: "percent",
  value: "",
  maxDiscountAmount: "",
  minOrderAmount: "",
  maxUses: "",
  maxUsesPerCustomer: "1",
  appliesTo: "all",
  appliesToIds: [],
  firstOrderOnly: false,
  newCustomersOnly: false,
  vipOnly: false,
  startsDate: "",
  startsTime: "",
  expiresDate: "",
  expiresTime: "",
  isActive: true,
  autoApply: false,
  stackable: false,
  combineWithPoints: true,
  combineWithReferral: true
};

const statusChipClass: Record<DiscountStatus, string> = {
  active: "bg-tart-green/10 text-tart-green",
  scheduled: "bg-tart-gold/15 text-tart-brown",
  expired: "bg-tart-red/10 text-tart-red-dark",
  exhausted: "bg-tart-charcoal/8 text-tart-muted",
  inactive: "bg-tart-charcoal/8 text-tart-muted"
};

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm";
const labelClass = "mb-1.5 block text-xs font-bold text-[#4a423a]";

function emptySummary(today: string): DiscountSummary {
  return { today, monthLabel: "ماه جاری", activeCount: 0, usedToday: 0, discountThisMonth: 0 };
}

function tehranDateOf(iso: string | null): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran" }).format(parsed);
}

function tehranTimeOf(iso: string | null): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(parsed);
}

function jalaliLabel(date: string): string {
  if (!date) return "";
  return formatJalali(`${date}T12:00:00+03:30`, true);
}

function formFromCode(code: DiscountCode): FormState {
  return {
    code: code.code,
    title: code.title ?? "",
    description: code.description ?? "",
    type: code.type,
    value: String(code.value),
    maxDiscountAmount: code.max_discount_amount === null ? "" : String(code.max_discount_amount),
    minOrderAmount: code.min_order_amount ? String(code.min_order_amount) : "",
    maxUses: code.max_uses === null ? "" : String(code.max_uses),
    maxUsesPerCustomer: String(code.max_uses_per_customer),
    appliesTo: code.applies_to,
    appliesToIds: [...code.applies_to_ids],
    firstOrderOnly: code.first_order_only,
    newCustomersOnly: code.new_customers_only,
    vipOnly: code.vip_only,
    startsDate: tehranDateOf(code.starts_at),
    startsTime: tehranTimeOf(code.starts_at),
    expiresDate: tehranDateOf(code.expires_at),
    expiresTime: tehranTimeOf(code.expires_at),
    isActive: code.is_active,
    autoApply: code.auto_apply,
    stackable: code.stackable,
    combineWithPoints: code.combine_with_points,
    combineWithReferral: code.combine_with_referral
  };
}

function valueLabel(code: DiscountCode): string {
  if (code.type === "percent") {
    const base = `${faNumber(code.value)}٪`;
    return code.max_discount_amount !== null ? `${base} تا سقف ${formatToman(code.max_discount_amount)}` : base;
  }
  return formatToman(code.value);
}

function rangeLabel(code: DiscountCode): string {
  const start = code.starts_at ? formatJalali(code.starts_at, true) : "از همین حالا";
  const end = code.expires_at ? formatJalali(code.expires_at, true) : "بدون پایان";
  return `${start} تا ${end}`;
}

function parseOptional(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value)) return "invalid";
  return value;
}

export default function DiscountManager({
  initialData,
  initialError,
  today
}: {
  initialData: DiscountData | null;
  initialError: string | null;
  today: string;
}) {
  const [codes, setCodes] = useLiveData<DiscountCode[]>(initialData?.codes ?? []);
  const [summary, setSummary] = useLiveData<DiscountSummary>(initialData?.summary ?? emptySummary(today));
  const [products, setProducts] = useLiveData<DiscountProduct[]>(initialData?.products ?? []);
  const [categories, setCategories] = useLiveData<DiscountCategory[]>(initialData?.categories ?? []);
  const [loading, setLoading] = useState(!initialData && !initialError);
  const [loadError, setLoadError] = useState(initialError ?? "");
  const [reloadKey, setReloadKey] = useState(0);

  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | DiscountStatus>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | DiscountType>("all");

  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function run() {
      try {
        const response = await fetch("/api/admin/discounts", { cache: "no-store", signal: controller.signal });
        const result = await response.json();
        if (!response.ok || !result.ok) {
          throw new Error(result.message ?? "خواندن کدهای تخفیف انجام نشد؛ دوباره تلاش کنید.");
        }
        setCodes((result.codes ?? []) as DiscountCode[]);
        setSummary((result.summary ?? emptySummary(today)) as DiscountSummary);
        setProducts((result.products ?? []) as DiscountProduct[]);
        setCategories((result.categories ?? []) as DiscountCategory[]);
        setLoadError("");
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "خواندن کدهای تخفیف انجام نشد؛ دوباره تلاش کنید.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void run();
    return () => controller.abort();
  }, [reloadKey, today, setCodes, setSummary, setProducts, setCategories, setLoading, setLoadError]);

  const filtered = useMemo(() => {
    const term = q.trim().toUpperCase();
    return codes.filter((code) => {
      const matchesQuery = !term || code.code.toUpperCase().includes(term) || (code.title ?? "").toUpperCase().includes(term);
      const matchesStatus = statusFilter === "all" || code.status === statusFilter;
      const matchesType = typeFilter === "all" || code.type === typeFilter;
      return matchesQuery && matchesStatus && matchesType;
    });
  }, [codes, q, statusFilter, typeFilter]);
  const hasActiveFilters = Boolean(q.trim() || statusFilter !== "all" || typeFilter !== "all");

  /* صفحه‌بندی فهرست کدها در سمت مرورگر: ۱۵ کد در هر صفحه، بدون ریلود */
  const CODES_PAGE_SIZE = 15;
  const [codesPage, setCodesPage] = useState(1);
  useEffect(() => {
    setCodesPage(1);
  }, [q, statusFilter, typeFilter, codes]);
  const codesPages = Math.max(1, Math.ceil(filtered.length / CODES_PAGE_SIZE));
  const safeCodesPage = Math.min(codesPage, codesPages);
  const visibleCodes = useMemo(
    () => filtered.slice((safeCodesPage - 1) * CODES_PAGE_SIZE, safeCodesPage * CODES_PAGE_SIZE),
    [filtered, safeCodesPage]
  );

  const targetOptions: { id: string; name: string; inactive?: boolean }[] = form.appliesTo === "product"
    ? products.map((product) => ({ id: product.id, name: product.name, inactive: !product.is_active }))
    : form.appliesTo === "category"
      ? categories.map((category) => ({ id: category.id, name: category.name }))
      : [];

  function updateForm(patch: Partial<FormState>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
  }

  function toggleTarget(id: string, checked: boolean) {
    setForm((current) => ({
      ...current,
      appliesToIds: checked
        ? [...current.appliesToIds, id]
        : current.appliesToIds.filter((entry) => entry !== id)
    }));
  }

  function startEdit(code: DiscountCode) {
    setEditingId(code.id);
    setForm(formFromCode(code));
    showAdminToast("ok", `ویرایش کد «${code.code}»؛ تغییرات را ذخیره کنید.`);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const code = form.code.trim().toUpperCase();
    if (code.length < 3) {
      showAdminToast("err", "کد تخفیف باید دست‌کم ۳ نویسه باشد.");
      return;
    }
    if (code.length > 50) {
      showAdminToast("err", "کد تخفیف حداکثر ۵۰ نویسه است.");
      return;
    }
    if (!DISCOUNT_CODE_PATTERN.test(code)) {
      showAdminToast("err", "کد تخفیف فقط حروف انگلیسی، عدد، خط تیره یا زیرخط می‌پذیرد.");
      return;
    }
    if (form.title.trim().length > 255) {
      showAdminToast("err", "عنوان طولانی است؛ حداکثر ۲۵۵ نویسه.");
      return;
    }
    if (form.description.trim().length > 1000) {
      showAdminToast("err", "توضیح طولانی است؛ حداکثر ۱۰۰۰ نویسه.");
      return;
    }
    const value = Number(form.value.trim());
    if (form.value.trim() === "" || !Number.isFinite(value) || !Number.isInteger(value) || value < 1) {
      showAdminToast("err", "مقدار تخفیف باید عدد صحیح و دست‌کم ۱ باشد.");
      return;
    }
    if (value > 1_000_000_000) {
      showAdminToast("err", "مقدار تخفیف بیش از حد مجاز است.");
      return;
    }
    if (form.type === "percent" && value > 100) {
      showAdminToast("err", "درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.");
      return;
    }
    const maxDiscountAmount = parseOptional(form.maxDiscountAmount);
    if (maxDiscountAmount === "invalid" || (maxDiscountAmount !== null && (!Number.isInteger(maxDiscountAmount) || maxDiscountAmount < 1))) {
      showAdminToast("err", "سقف تخفیف باید عدد صحیح و دست‌کم ۱ باشد.");
      return;
    }
    const minOrderAmount = parseOptional(form.minOrderAmount);
    if (minOrderAmount === "invalid" || (minOrderAmount !== null && (!Number.isInteger(minOrderAmount) || minOrderAmount < 0))) {
      showAdminToast("err", "حداقل مبلغ سفارش باید عدد صحیح باشد.");
      return;
    }
    const maxUses = parseOptional(form.maxUses);
    if (maxUses === "invalid" || (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1))) {
      showAdminToast("err", "سقف کل استفاده باید عدد صحیح و دست‌کم ۱ باشد.");
      return;
    }
    const maxUsesPerCustomer = parseOptional(form.maxUsesPerCustomer);
    if (
      maxUsesPerCustomer === "invalid" ||
      (maxUsesPerCustomer !== null && (!Number.isInteger(maxUsesPerCustomer) || maxUsesPerCustomer < 1))
    ) {
      showAdminToast("err", "سقف استفادهٔ هر مشتری باید عدد صحیح و دست‌کم ۱ باشد.");
      return;
    }
    if (maxUsesPerCustomer !== null && maxUsesPerCustomer > 1000) {
      showAdminToast("err", "سقف استفادهٔ هر مشتری بیش از حد مجاز است.");
      return;
    }
    if (form.appliesTo !== "all" && form.appliesToIds.length === 0) {
      showAdminToast(
        "err",
        form.appliesTo === "product" ? "دست‌کم یک محصول را انتخاب کنید." : "دست‌کم یک دسته را انتخاب کنید."
      );
      return;
    }
    if (form.startsDate && form.expiresDate) {
      const startClock = form.startsTime || "00:00";
      const endClock = form.expiresTime || "23:59";
      if (`${form.expiresDate}T${endClock}` <= `${form.startsDate}T${startClock}`) {
        showAdminToast("err", "زمان پایان باید بعد از زمان شروع باشد.");
        return;
      }
    }

    const payload = {
      code,
      title: form.title.trim(),
      description: form.description.trim(),
      type: form.type,
      value,
      maxDiscountAmount,
      minOrderAmount,
      maxUses,
      maxUsesPerCustomer,
      appliesTo: form.appliesTo,
      appliesToIds: form.appliesTo === "all" ? [] : form.appliesToIds,
      firstOrderOnly: form.firstOrderOnly,
      newCustomersOnly: form.newCustomersOnly,
      vipOnly: form.vipOnly,
      startsDate: form.startsDate,
      startsTime: form.startsDate ? form.startsTime : "",
      expiresDate: form.expiresDate,
      expiresTime: form.expiresDate ? form.expiresTime : "",
      isActive: form.isActive,
      autoApply: form.autoApply,
      stackable: form.stackable,
      combineWithPoints: form.combineWithPoints,
      combineWithReferral: form.combineWithReferral
    };

    setSaving(true);
    try {
      const response = await fetch(
        editingId ? `/api/admin/discounts/${encodeURIComponent(editingId)}` : "/api/admin/discounts",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }
      );
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "ذخیرهٔ کد تخفیف انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      showAdminToast("ok", result.message ?? "کد تخفیف ذخیره شد.");
      resetForm();
      setReloadKey((key) => key + 1);
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(code: DiscountCode) {
    if (busyId) return;
    setBusyId(code.id);
    try {
      const response = await fetch(`/api/admin/discounts/${encodeURIComponent(code.id)}/toggle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !code.is_active })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "تغییر وضعیت کد تخفیف انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      showAdminToast("ok", result.message ?? "وضعیت کد تخفیف تغییر کرد.");
      setReloadKey((key) => key + 1);
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusyId(null);
    }
  }

  async function remove(code: DiscountCode) {
    if (busyId) return;
    if (!(await confirmAction(`کد تخفیف «${code.code}» حذف شود؟ این کار برگشت‌پذیر نیست.`))) return;
    setBusyId(code.id);
    try {
      const response = await fetch(`/api/admin/discounts/${encodeURIComponent(code.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "حذف کد تخفیف انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      showAdminToast("ok", result.message ?? "کد تخفیف حذف شد.");
      if (editingId === code.id) resetForm();
      setReloadKey((key) => key + 1);
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-5">
      <AdminPageHeader
        eyebrow="فروش و بازاریابی"
        title="مدیریت تخفیف‌ها"
        description="کدهای تخفیف فروشگاه را بسازید، ویرایش کنید، سریع فعال یا غیرفعال کنید و قواعدی را که تسویه به آن‌ها توجه می‌کند مدیریت کنید."
        actions={
          <button
            type="button"
            onClick={() => resetForm()}
            className="rounded-full bg-tart-red px-5 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark"
          >
            کد جدید
          </button>
        }
      />

      <AdminFilterBar
        label="فیلتر کدهای تخفیف"
        clear={
          hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setStatusFilter("all");
                setTypeFilter("all");
              }}
              className="inline-flex min-h-10 items-center rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
            >
              پاک‌کردن فیلترها
            </button>
          ) : null
        }
      >
        <div className="grid gap-2 sm:grid-cols-[1.5fr_1fr_1fr]">
          <label className="block">
            <span className="sr-only">جست‌وجوی کد تخفیف</span>
            <input
              value={q}
              onChange={(event) => setQ(event.target.value)}
              maxLength={100}
              placeholder="جست‌وجوی کد یا عنوان…"
              className={inputClass}
            />
          </label>
          <label className="block">
            <span className="sr-only">فیلتر وضعیت</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as "all" | DiscountStatus)}
              className={inputClass}
            >
              <option value="all">همهٔ وضعیت‌ها</option>
              {DISCOUNT_STATUSES.map((status) => (
                <option key={status} value={status}>{DISCOUNT_STATUS_LABELS[status]}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="sr-only">فیلتر نوع تخفیف</span>
            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value as "all" | DiscountType)}
              className={inputClass}
            >
              <option value="all">همهٔ نوع‌ها</option>
              {DISCOUNT_TYPES.map((type) => (
                <option key={type} value={type}>{DISCOUNT_TYPE_LABELS[type]}</option>
              ))}
            </select>
          </label>
        </div>
      </AdminFilterBar>

      <div className="grid gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-tart-red/15 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">کدهای فعال</p>
          <p className="mt-2 font-nums text-2xl font-extrabold text-tart-red-dark">
            {faNumber(summary.activeCount)} <span className="text-sm font-bold">کد</span>
          </p>
        </article>
        <article className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">استفاده‌شده امروز</p>
          <p className="mt-2 font-nums text-2xl font-extrabold">
            {faNumber(summary.usedToday)} <span className="text-sm font-bold">بار</span>
          </p>
        </article>
        <article className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">تخفیف این ماه</p>
          <p className="mt-2 font-nums text-2xl font-extrabold">
            {Number(summary.discountThisMonth).toLocaleString("fa-IR")} <span className="text-sm font-bold">تومان</span>
          </p>
          <p className="mt-1 text-[10px] text-tart-muted">از ابتدای {summary.monthLabel}</p>
        </article>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.7fr_1fr]">
        <section
          className="min-w-0 overflow-hidden rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]"
          aria-labelledby="discounts-list-title"
        >
          <div className="border-b border-tart-charcoal/8 p-4">
            <div>
              <h2 id="discounts-list-title" className="text-base font-extrabold">کدهای تخفیف</h2>
              <p className="mt-1 text-xs text-tart-muted">
                {faNumber(filtered.length)} از {faNumber(codes.length)} کد
              </p>
            </div>
          </div>

          {loadError && codes.length > 0 && (
            <p role="alert" className="m-4 rounded-xl border border-tart-red/20 bg-tart-red/5 p-3 text-xs leading-6 text-tart-red-dark">
              {loadError}
            </p>
          )}

          {loading ? (
            <div className="p-4">
              <AdminInlineListSkeleton rows={5} />
            </div>
          ) : loadError && codes.length === 0 ? (
            <p role="alert" className="m-4 rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
              {loadError}
            </p>
          ) : filtered.length === 0 ? (
            <div className="p-4">
              <AdminEmptyState
                filtered={codes.length > 0}
                onClear={() => {
                  setQ("");
                  setStatusFilter("all");
                  setTypeFilter("all");
                }}
                title="هنوز کد تخفیفی ساخته نشده است."
                description="از فرم روبه‌رو اولین کد تخفیف را بسازید تا در سبد و تسویه قابل استفاده باشد."
                action={{
                  label: "ساخت اولین کد تخفیف",
                  onClick: () => {
                    const form = document.getElementById("discount-form");
                    form?.scrollIntoView({ behavior: "smooth", block: "start" });
                    form?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
                  }
                }}
              />
            </div>
          ) : (
            <AdminResponsiveTable
              wrapperClassName="overflow-x-auto"
              tableClassName="w-full min-w-[720px] text-right text-xs"
            >
              <thead className="bg-tart-cream text-[11px] text-tart-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-bold">کد و عنوان</th>
                  <th scope="col" className="px-4 py-3 font-bold">وضعیت</th>
                  <th scope="col" className="px-4 py-3 font-bold">نوع و مقدار</th>
                  <th scope="col" className="px-4 py-3 font-bold">بازهٔ اعتبار</th>
                  <th scope="col" className="px-4 py-3 font-bold">استفاده</th>
                  <th scope="col" className="px-4 py-3 font-bold">اقدام‌ها</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-tart-charcoal/8">
                {visibleCodes.map((code) => {
                  const percentUsed = code.max_uses !== null && code.max_uses > 0
                    ? Math.min(100, Math.round((code.used_count / code.max_uses) * 100))
                    : null;
                  return (
                    <tr key={code.id} className="align-top">
                      <td data-label="کد و عنوان" data-card="primary" className="px-4 py-3">
                        <strong dir="ltr" className="block font-latin text-sm font-extrabold">{code.code}</strong>
                        {code.title && <p className="mt-1 text-[11px] leading-5 text-tart-muted">{code.title}</p>}
                        <p className="mt-1 text-[10px] leading-5 text-tart-muted">
                          {code.applies_to_label}
                          {code.applies_to_names.length > 0 ? `: ${code.applies_to_names.join("، ")}` : ""}
                        </p>
                        {(code.first_order_only || code.new_customers_only || code.vip_only || code.auto_apply || code.stackable || !code.combine_with_points || !code.combine_with_referral) && (
                          <p className="mt-1 flex flex-wrap gap-1">
                            {code.auto_apply && (
                              <span className="rounded-full bg-tart-red/10 px-2 py-0.5 text-[10px] font-bold text-tart-red-dark">اعمال خودکار</span>
                            )}
                            {code.stackable && (
                              <span className="rounded-full bg-tart-green/10 px-2 py-0.5 text-[10px] font-bold text-tart-green">قابل روی‌هم‌افتادن</span>
                            )}
                            {!code.combine_with_points && (
                              <span className="rounded-full bg-tart-charcoal/8 px-2 py-0.5 text-[10px] font-bold text-tart-muted">بدون امتیاز</span>
                            )}
                            {!code.combine_with_referral && (
                              <span className="rounded-full bg-tart-charcoal/8 px-2 py-0.5 text-[10px] font-bold text-tart-muted">بدون کد معرف</span>
                            )}
                            {code.first_order_only && (
                              <span className="rounded-full bg-tart-gold/15 px-2 py-0.5 text-[10px] font-bold text-tart-brown">فقط اولین سفارش</span>
                            )}
                            {code.new_customers_only && (
                              <span className="rounded-full bg-tart-gold/15 px-2 py-0.5 text-[10px] font-bold text-tart-brown">فقط مشتری جدید</span>
                            )}
                            {code.vip_only && (
                              <span className="rounded-full bg-tart-gold/15 px-2 py-0.5 text-[10px] font-bold text-tart-brown">فقط مشتری ویژه</span>
                            )}
                          </p>
                        )}
                        <p className="mt-1 text-[10px] text-tart-muted">
                          حداقل سفارش: {code.min_order_amount > 0 ? formatToman(code.min_order_amount) : "بدون حداقل"}
                        </p>
                      </td>
                      <td data-label="وضعیت" data-card="status" className="px-4 py-3">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${statusChipClass[code.status]}`}>
                          {code.status_label}
                        </span>
                      </td>
                      <td data-label="نوع و مقدار" data-card="amount" className="px-4 py-3">
                        <span className="block text-[11px] font-bold">{code.type_label}</span>
                        <span className="mt-1 block font-nums text-[11px] text-tart-muted">{valueLabel(code)}</span>
                      </td>
                      <td data-label="بازهٔ اعتبار" className="px-4 py-3 text-[11px] leading-5 text-tart-muted">{rangeLabel(code)}</td>
                      <td data-label="استفاده" className="px-4 py-3">
                        <p className="font-nums text-[11px] font-bold">
                          {faNumber(code.used_count)}
                          {code.max_uses !== null ? ` از ${faNumber(code.max_uses)}` : " · بدون سقف"}
                        </p>
                        {percentUsed !== null && (
                          <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-tart-charcoal/8" aria-hidden="true">
                            <span
                              className={`block h-full rounded-full ${percentUsed >= 100 ? "bg-tart-red" : "bg-tart-gold"}`}
                              style={{ width: `${percentUsed}%` }}
                            />
                          </div>
                        )}
                        <p className="mt-1 text-[10px] text-tart-muted">
                          هر مشتری حداکثر {faNumber(code.max_uses_per_customer)} بار
                        </p>
                      </td>
                      <td data-label="اقدام‌ها" data-card="actions" className="px-4 py-3">
                        <div className="flex flex-col gap-1.5">
                          <a
                            href={`/admin/discounts/${code.id}`}
                            className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-center text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
                          >
                            تاریخچه
                          </a>
                          <button
                            type="button"
                            onClick={() => startEdit(code)}
                            className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark"
                          >
                            ویرایش
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleActive(code)}
                            disabled={busyId !== null}
                            className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-[11px] font-bold transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:opacity-50"
                          >
                            {busyId === code.id ? "در حال ثبت…" : code.is_active ? "غیرفعال کن" : "فعال کن"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void remove(code)}
                            disabled={busyId !== null}
                            className="rounded-full border border-tart-red/20 px-3 py-1.5 text-[11px] font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:opacity-50"
                          >
                            حذف
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </AdminResponsiveTable>
          )}

          {!loading && filtered.length === 0 && (
            <div className="border-t border-tart-charcoal/8 px-4 py-3">
              <AdminResultsCount>
                {faNumber(filtered.length)} از {faNumber(codes.length)} کد
              </AdminResultsCount>
            </div>
          )}

          {!loading && filtered.length > 0 && (
            <div id="discounts-list-top" className="border-t border-tart-charcoal/8 px-4 py-3 scroll-mt-24">
              <AdminPagination
                page={safeCodesPage}
                pages={codesPages}
                total={filtered.length}
                unit="کد تخفیف"
                anchorId="discounts-list-top"
                onPageChange={setCodesPage}
                label="صفحه"
              />
            </div>
          )}
        </section>

        <form
          id="discount-form"
          onSubmit={(event) => void save(event)}
          className="h-fit space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)] lg:sticky lg:top-40"
          aria-labelledby="discount-form-title"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="discount-form-title" className="text-base font-extrabold">
              {editingId ? "ویرایش کد تخفیف" : "ساخت کد تخفیف"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={() => resetForm()}
                className="rounded-full border border-tart-charcoal/10 px-3 py-1.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
              >
                انصراف از ویرایش
              </button>
            )}
          </div>

          <label className="block">
            <span className={labelClass}>کد تخفیف</span>
            <input
              dir="ltr"
              value={form.code}
              onChange={(event) => updateForm({ code: event.target.value.toUpperCase() })}
              maxLength={50}
              placeholder="مثلاً WELCOME10"
              className={`${inputClass} text-left font-latin`}
              required
            />
            <small className="mt-1 block text-[10px] text-tart-muted">حروف انگلیسی، عدد، خط تیره یا زیرخط؛ ۳ تا ۵۰ نویسه.</small>
          </label>

          <label className="block">
            <span className={labelClass}>عنوان (اختیاری)</span>
            <input
              value={form.title}
              onChange={(event) => updateForm({ title: event.target.value })}
              maxLength={255}
              placeholder="مثلاً تخفیف اولین خرید"
              className={inputClass}
            />
          </label>

          <label className="block">
            <span className={labelClass}>توضیح (اختیاری)</span>
            <textarea
              value={form.description}
              onChange={(event) => updateForm({ description: event.target.value })}
              maxLength={1000}
              rows={2}
              placeholder="توضیح کوتاه برای مدیران پنل"
              className={inputClass}
            />
          </label>

          <fieldset>
            <legend className={labelClass}>نوع تخفیف</legend>
            <div className="flex flex-wrap gap-2">
              {DISCOUNT_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={form.type === type}
                  onClick={() => updateForm({ type })}
                  className={`rounded-xl border px-3.5 py-2 text-xs font-bold transition ${form.type === type ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream"}`}
                >
                  {DISCOUNT_TYPE_LABELS[type]}
                </button>
              ))}
            </div>
            <small className="mt-2 block text-[10px] leading-5 text-tart-muted">
              درصدی و مبلغ ثابت از جمع سفارش کم می‌شوند؛ پیک رایگان فقط هزینهٔ ارسال پیک را صفر می‌کند، بخر و ببر به‌ازای هر چند عدد چند نان را رایگان می‌کند، پلکان تعداد با رسیدن تعداد هر نان درصد بیشتری می‌دهد و هدیهٔ خوش‌آمد فقط روی اولین سفارش مشتری اعمال می‌شود.
            </small>
          </fieldset>

          <label className="block">
            <span className={labelClass}>{form.type === "percent" ? "درصد تخفیف (۱ تا ۱۰۰)" : "مبلغ تخفیف (تومان)"}</span>
            <input
              type="number"
              inputMode="numeric"
              dir="ltr"
              min={1}
              max={form.type === "percent" ? 100 : 1_000_000_000}
              step={1}
              value={form.value}
              onChange={(event) => updateForm({ value: event.target.value })}
              placeholder={form.type === "percent" ? "مثلاً 10" : "مثلاً 50000"}
              className={`${inputClass} text-left font-nums`}
              required
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>سقف تخفیف (تومان)</span>
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={1}
                step={1}
                value={form.maxDiscountAmount}
                onChange={(event) => updateForm({ maxDiscountAmount: event.target.value })}
                placeholder="اختیاری"
                className={`${inputClass} text-left font-nums`}
              />
              <small className="mt-1 block text-[10px] text-tart-muted">فقط برای تخفیف درصدی.</small>
            </label>
            <label className="block">
              <span className={labelClass}>حداقل مبلغ سفارش (تومان)</span>
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={0}
                step={1}
                value={form.minOrderAmount}
                onChange={(event) => updateForm({ minOrderAmount: event.target.value })}
                placeholder="بدون حداقل"
                className={`${inputClass} text-left font-nums`}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>سقف کل استفاده</span>
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={1}
                step={1}
                value={form.maxUses}
                onChange={(event) => updateForm({ maxUses: event.target.value })}
                placeholder="بی‌نهایت"
                className={`${inputClass} text-left font-nums`}
              />
            </label>
            <label className="block">
              <span className={labelClass}>سقف استفادهٔ هر مشتری</span>
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={1}
                max={1000}
                step={1}
                value={form.maxUsesPerCustomer}
                onChange={(event) => updateForm({ maxUsesPerCustomer: event.target.value })}
                className={`${inputClass} text-left font-nums`}
              />
            </label>
          </div>

          <fieldset>
            <legend className={labelClass}>محدودهٔ اعتبار</legend>
            <div className="flex flex-wrap gap-2">
              {DISCOUNT_APPLIES_TO.map((scope) => (
                <button
                  key={scope}
                  type="button"
                  aria-pressed={form.appliesTo === scope}
                  onClick={() => updateForm({ appliesTo: scope, appliesToIds: [] })}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${form.appliesTo === scope ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-tart-cream"}`}
                >
                  {DISCOUNT_APPLIES_TO_LABELS[scope]}
                </button>
              ))}
            </div>
            {form.appliesTo !== "all" && (
              <div className="mt-3">
                <p className="mb-2 text-[11px] text-tart-muted">
                  {form.appliesTo === "product" ? "محصول‌های مشمول کد را تیک بزنید." : "دسته‌های مشمول کد را تیک بزنید."}
                  {form.appliesToIds.length > 0 ? ` (${faNumber(form.appliesToIds.length)} انتخاب)` : ""}
                </p>
                <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-tart-charcoal/10 bg-tart-cream p-2">
                  {targetOptions.length === 0 ? (
                    <p className="px-2 py-3 text-xs text-tart-muted">
                      {form.appliesTo === "product" ? "محصولی ثبت نشده است." : "دسته‌ای ثبت نشده است."}
                    </p>
                  ) : (
                    targetOptions.map((option) => (
                      <label key={option.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-white">
                        <input
                          type="checkbox"
                          checked={form.appliesToIds.includes(option.id)}
                          onChange={(event) => toggleTarget(option.id, event.target.checked)}
                          className="accent-[#d92626]"
                        />
                        <span>{option.name}</span>
                        {option.inactive && (
                          <span className="rounded-full bg-tart-charcoal/8 px-2 py-0.5 text-[10px] font-bold text-tart-muted">غیرفعال</span>
                        )}
                      </label>
                    ))
                  )}
                </div>
              </div>
            )}
          </fieldset>

          <fieldset>
            <legend className={labelClass}>شرط‌های مشتری</legend>
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={form.firstOrderOnly}
                  onChange={(event) => updateForm({ firstOrderOnly: event.target.checked })}
                  className="accent-[#d92626]"
                />
                فقط اولین سفارش
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={form.newCustomersOnly}
                  onChange={(event) => updateForm({ newCustomersOnly: event.target.checked })}
                  className="accent-[#d92626]"
                />
                فقط مشتریان جدید
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={form.vipOnly}
                  onChange={(event) => updateForm({ vipOnly: event.target.checked })}
                  className="accent-[#d92626]"
                />
                فقط مشتریان ویژه
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend className={labelClass}>زمان شروع (اختیاری)</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[10px] text-tart-muted">تاریخ</span>
                <JalaliDatePicker
                  value={form.startsDate}
                  onChange={(date) => updateForm({ startsDate: date })}
                  clearable
                  className={`${inputClass} text-left font-nums`}
                  ariaLabel="تاریخ شروع تخفیف"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] text-tart-muted">ساعت</span>
                <input
                  type="time"
                  dir="ltr"
                  value={form.startsTime}
                  onChange={(event) => updateForm({ startsTime: event.target.value })}
                  disabled={!form.startsDate}
                  className={`${inputClass} text-left font-nums`}
                />
              </label>
            </div>
            <small className="mt-1 block text-[10px] text-tart-muted">
              {form.startsDate ? `${jalaliLabel(form.startsDate)}${form.startsTime ? ` · ساعت ${form.startsTime}` : ""}` : "خالی = از همین حالا"}
            </small>
          </fieldset>

          <fieldset>
            <legend className={labelClass}>زمان پایان (اختیاری)</legend>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-[10px] text-tart-muted">تاریخ</span>
                <JalaliDatePicker
                  value={form.expiresDate}
                  onChange={(date) => updateForm({ expiresDate: date })}
                  clearable
                  className={`${inputClass} text-left font-nums`}
                  ariaLabel="تاریخ پایان تخفیف"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] text-tart-muted">ساعت</span>
                <input
                  type="time"
                  dir="ltr"
                  value={form.expiresTime}
                  onChange={(event) => updateForm({ expiresTime: event.target.value })}
                  disabled={!form.expiresDate}
                  className={`${inputClass} text-left font-nums`}
                />
              </label>
            </div>
            <small className="mt-1 block text-[10px] text-tart-muted">
              {form.expiresDate ? `${jalaliLabel(form.expiresDate)}${form.expiresTime ? ` · ساعت ${form.expiresTime}` : ""}` : "خالی = بدون تاریخ پایان"}
            </small>
          </fieldset>

                          <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                            <input
                              type="checkbox"
                              checked={form.isActive}
                              onChange={(event) => updateForm({ isActive: event.target.checked })}
                              className="accent-[#d92626]"
                            />
                            این کد فعال باشد
                          </label>

          <fieldset>
            <legend className={labelClass}>اعمال و ترکیب تخفیف</legend>
            <div className="space-y-2">
              <label className="flex cursor-pointer items-start gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={form.autoApply}
                  onChange={(event) => updateForm({ autoApply: event.target.checked })}
                  className="mt-1 accent-[#d92626]"
                />
                <span>
                  اعمال خودکار
                  <small className="mt-0.5 block font-normal leading-5 text-tart-muted">اگر مشتری کدی وارد نکند، بهترین کد واجد شرایط خودکار در سبد و تسویه اعمال می‌شود.</small>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={form.combineWithPoints}
                  onChange={(event) => updateForm({ combineWithPoints: event.target.checked })}
                  className="mt-1 accent-[#d92626]"
                />
                <span>
                  قابل جمع با امتیاز وفاداری
                  <small className="mt-0.5 block font-normal leading-5 text-tart-muted">اگر خاموش باشد، این کد با مصرف امتیاز هم‌زمان اعمال نمی‌شود.</small>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={form.combineWithReferral}
                  onChange={(event) => updateForm({ combineWithReferral: event.target.checked })}
                  className="mt-1 accent-[#d92626]"
                />
                <span>
                  قابل جمع با کد معرف دوستان
                  <small className="mt-0.5 block font-normal leading-5 text-tart-muted">اگر خاموش باشد، این کد با کد معرف روی یک سفارش جمع نمی‌شود.</small>
                </span>
              </label>
              <label className="flex cursor-pointer items-start gap-2 text-xs font-bold">
                <input
                  type="checkbox"
                  checked={form.stackable}
                  onChange={(event) => updateForm({ stackable: event.target.checked })}
                  className="mt-1 accent-[#d92626]"
                />
                <span>
                  قابل روی‌هم‌افتادن با کد دیگر
                  <small className="mt-0.5 block font-normal leading-5 text-tart-muted">اگر هر دو کد این گزینه را داشته باشند، هر دو اعمال می‌شوند؛ در غیر این صورت فقط بهترین کد اعمال می‌شود.</small>
                </span>
              </label>
            </div>
          </fieldset>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-50"
          >
            {saving ? "در حال ذخیره…" : editingId ? "ذخیرهٔ ویرایش" : "ساخت کد تخفیف"}
          </button>
        </form>
      </div>
    </div>
  );
}
