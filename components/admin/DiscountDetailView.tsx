"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import { showAdminToast } from "@/components/admin/AdminToast";
import AdminResponsiveTable from "@/components/admin/AdminResponsiveTable";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import Link from "next/link";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import type { DiscountCustomerType, DiscountDetailData } from "@/lib/discount-detail";

const customerTypeLabels: Record<DiscountCustomerType, string> = {
  new: "مشتری جدید",
  returning: "مشتری قبلی",
  guest: "مهمان"
};

const customerTypeChipClasses: Record<DiscountCustomerType, string> = {
  new: "bg-tart-green/10 text-tart-green",
  returning: "bg-tart-gold/15 text-tart-brown",
  guest: "bg-tart-charcoal/6 text-tart-muted"
};

const cardClass = "rounded-2xl border border-tart-charcoal/8 bg-white p-4 sm:p-5";

function csvCell(value: string | number): string {
  const text = String(value);
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function jalaliDateTime(value: string | null): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return formatJalali(parsed, true);
}

function discountValueLabel(type: string, value: number): string {
  if (type === "percent") return `${faNumber(value)}٪`;
  if (type === "fixed") return formatToman(value);
  return value ? `${faNumber(value)} (${type})` : type;
}

export default function DiscountDetailView({
  initialDetail,
  loadError
}: {
  initialDetail: DiscountDetailData | null;
  loadError: string | null;
}) {
  const router = useRouter();
  const [detail, setDetail] = useState(initialDetail);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialDetail) setDetail(initialDetail);
  }, [initialDetail]);

  if (!detail) {
    return (
      <div className="space-y-4">
        <Link href="/admin/discounts" className="inline-block text-xs font-bold text-tart-red-dark hover:underline">
          بازگشت به مدیریت تخفیف‌ها
        </Link>
        <p role="alert" className="rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
          {loadError ?? "این کد تخفیف پیدا نشد."}
        </p>
      </div>
    );
  }

  const { discount, usage, totals } = detail;

  async function stopCode() {
    if (!discount || !discount.is_active || busy) return;
    if (!(await confirmAction(`کد تخفیف «${discount.code}» متوقف شود؟ بعد از توقف در تسویه پذیرفته نمی‌شود.`))) return;
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/discounts/${encodeURIComponent(discount.id)}/stop`, { method: "POST" });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        showAdminToast("err", result.message ?? "توقف کد تخفیف انجام نشد؛ دوباره تلاش کنید.");
        return;
      }
      setDetail((current) => current ? { ...current, discount: { ...current.discount, is_active: false } } : current);
      showAdminToast("ok", result.message ?? "کد تخفیف متوقف شد.");
      router.refresh();
    } catch {
      showAdminToast("err", "ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    if (!detail) return;
    const rows: (string | number)[][] = [
      ["شماره سفارش", "مشتری", "نوع مشتری", "مبلغ تخفیف (تومان)", "جمع سفارش (تومان)", "تاریخ مصرف"],
      ...detail.usage.map((row) => [
        row.order_number,
        row.customer_name,
        customerTypeLabels[row.customer_type],
        row.discount_amount,
        row.order_total,
        row.used_at_label
      ])
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `tart-discount-${detail.discount.code.replace(/[^\w-]+/g, "-")}-usage.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link href="/admin/discounts" className="inline-block text-xs font-bold text-tart-red-dark hover:underline">
            بازگشت به مدیریت تخفیف‌ها
          </Link>
          <p className="mt-2 text-xs font-bold text-tart-red-dark">تاریخچهٔ مصرف کد تخفیف</p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-extrabold">
            <span dir="ltr" className="font-latin">{discount.code}</span>
            <span className={`rounded-full px-3 py-1 text-xs font-bold ${discount.is_active ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"}`}>
              {discount.is_active ? "فعال" : "متوقف"}
            </span>
          </h1>
          {discount.title && <p className="mt-1 text-sm text-tart-muted">{discount.title}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            disabled={usage.length === 0}
            className="rounded-full border border-tart-charcoal/12 bg-white px-5 py-2.5 text-sm font-bold transition-colors hover:border-tart-red/50 hover:text-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            خروجی CSV
          </button>
          <button
            type="button"
            onClick={() => void stopCode()}
            disabled={!discount.is_active || busy}
            className="rounded-full bg-tart-red px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? "در حال توقف…" : discount.is_active ? "توقف کد" : "کد متوقف شده است"}
          </button>
        </div>
      </header>

      {loadError && (
        <p role="alert" className="rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">
          {loadError}
        </p>
      )}

      <section aria-label="مشخصات کد" className={`${cardClass} text-sm`}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <p className="text-xs text-tart-muted">مقدار تخفیف</p>
            <p className="mt-1 font-bold">{discountValueLabel(discount.type, discount.value)}</p>
          </div>
          <div>
            <p className="text-xs text-tart-muted">بازهٔ اعتبار</p>
            <p className="mt-1 font-nums">{discount.starts_at ? jalaliDateTime(discount.starts_at) : "از ابتدا"} تا {discount.expires_at ? jalaliDateTime(discount.expires_at) : "بدون پایان"}</p>
          </div>
          <div>
            <p className="text-xs text-tart-muted">مصرف ثبت‌شده</p>
            <p className="mt-1 font-nums">{faNumber(discount.used_count)}{discount.max_uses !== null ? ` از ${faNumber(discount.max_uses)}` : ""}</p>
          </div>
        </div>
      </section>

      <section aria-label="جمع‌های کد" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <article className={`${cardClass} text-center`}>
          <p className="text-xs text-tart-muted">سفارش‌های استفاده‌شده</p>
          <strong className="mt-1 block font-nums text-2xl">{faNumber(totals.ordersUsed)}</strong>
        </article>
        <article className="rounded-2xl border border-tart-red/15 bg-white p-4 text-center sm:p-5">
          <p className="text-xs text-tart-red-dark">کل تخفیف داده‌شده</p>
          <strong className="mt-1 block font-nums text-2xl text-tart-red-dark">{formatToman(totals.totalDiscount, false)} <span className="text-xs font-bold">تومان</span></strong>
        </article>
        <article className={`${cardClass} text-center`}>
          <p className="text-xs text-tart-muted">درآمد سفارش‌های این کد</p>
          <strong className="mt-1 block font-nums text-2xl">{formatToman(totals.revenue, false)} <span className="text-xs font-bold">تومان</span></strong>
        </article>
        <article className={`${cardClass} text-center`}>
          <p className="text-xs text-tart-muted">میانگین سفارش</p>
          <strong className="mt-1 block font-nums text-2xl">{formatToman(totals.averageOrder, false)} <span className="text-xs font-bold">تومان</span></strong>
        </article>
        <article className={`${cardClass} text-center`}>
          <p className="text-xs text-tart-muted">مشتریان جدید در این مصرف</p>
          <strong className="mt-1 block font-nums text-2xl text-tart-green">{faNumber(totals.newCustomers)}</strong>
        </article>
        <article className={`${cardClass} text-center`}>
          <p className="text-xs text-tart-muted">مشتریان قبلی در این مصرف</p>
          <strong className="mt-1 block font-nums text-2xl text-tart-brown">{faNumber(totals.returningCustomers)}</strong>
        </article>
      </section>
      {totals.guestRedemptions > 0 && (
        <p className="text-xs leading-6 text-tart-muted">
          {faNumber(totals.guestRedemptions)} مصرف بدون حساب کاربری (مهمان) هم ثبت شده است.
        </p>
      )}

      <section
        className="overflow-hidden rounded-2xl border border-tart-charcoal/8 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        aria-labelledby="discount-usage-title"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-tart-charcoal/8 p-4">
          <div>
            <h2 id="discount-usage-title" className="text-base font-extrabold">مصرف‌های این کد</h2>
            <p className="mt-1 text-xs text-tart-muted">هر سفارشی که این کد روی آن اعمال شده است</p>
          </div>
          <span className="rounded-full bg-tart-cream px-3 py-1 text-xs font-bold text-tart-muted">{faNumber(usage.length)} ردیف</span>
        </div>

        {usage.length === 0 ? (
          <div className="p-4">
            <AdminEmptyState
              title="این کد تخفیف هنوز در هیچ سفارشی استفاده نشده است."
              description="پس از اعمال این کد روی سفارش‌ها، مصرف‌ها و آمار آن‌ها همین‌جا دیده می‌شود."
              action={{ label: "بازگشت به کدهای تخفیف", href: "/admin/discounts" }}
            />
          </div>
        ) : (
          <AdminResponsiveTable
            wrapperClassName="overflow-x-auto px-4 pb-4 sm:px-0 sm:pb-0"
            tableClassName="w-full min-w-[640px] text-sm"
          >
            <thead>
              <tr className="border-b border-tart-charcoal/8 text-right text-xs text-tart-muted">
                <th scope="col" className="px-4 py-2.5">شماره سفارش</th>
                <th scope="col" className="px-4 py-2.5">مشتری</th>
                <th scope="col" className="px-4 py-2.5">مبلغ تخفیف</th>
                <th scope="col" className="px-4 py-2.5">تاریخ</th>
              </tr>
            </thead>
            <tbody>
              {usage.map((row) => (
                <tr key={row.id} className="border-b border-tart-charcoal/5 last:border-0">
                  <td data-label="شماره سفارش" data-card="primary" className="whitespace-nowrap px-4 py-3">
                    {row.order_id ? (
                      <Link href={`/admin/orders/${row.order_id}`} dir="ltr" className="font-latin font-bold text-tart-red-dark hover:underline">
                        {row.order_number}
                      </Link>
                    ) : (
                      <span dir="ltr" className="font-latin">{row.order_number}</span>
                    )}
                  </td>
                  <td data-label="مشتری" className="px-4 py-3">
                    <span className="font-bold">{row.customer_name}</span>
                    <span className={`mr-2 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${customerTypeChipClasses[row.customer_type]}`}>
                      {customerTypeLabels[row.customer_type]}
                    </span>
                  </td>
                  <td data-label="مبلغ تخفیف" data-card="amount" className="whitespace-nowrap px-4 py-3 font-nums">{formatToman(row.discount_amount, false)} تومان</td>
                  <td data-label="تاریخ" className="whitespace-nowrap px-4 py-3 font-nums text-xs text-tart-muted">{row.used_at_label}</td>
                </tr>
              ))}
            </tbody>
          </AdminResponsiveTable>
        )}
      </section>
    </div>
  );
}
