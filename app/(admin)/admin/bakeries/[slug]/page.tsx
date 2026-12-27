import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth/admin";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import { tehranToday } from "@/lib/admin/tehran";
import {
  bakeryIsOpenNow,
  bakeryLicenseValid,
  bakeryPhoneHref,
  bakeryTodayHours,
  breadLabel,
  formatBakeryHours,
  formatBakeryPhone,
  loadBakeries,
  productStockState,
  type Bakery
} from "@/lib/bakeries";
import StockChip from "@/components/b2b/StockChip";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "جزئیات نانوایی | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

type B2BRequestRow = {
  id: string;
  tracking_code: string;
  contact_name: string;
  business_name: string;
  phone: string;
  items: unknown;
  delivery_method: string;
  delivery_date: string;
  status: string;
  created_at: string;
};

const requestStatusLabels: Record<string, string> = {
  new: "در انتظار بررسی",
  accepted: "پذیرفته‌شده",
  preparing: "در حال آماده‌سازی",
  ready: "آماده",
  delivered: "تحویل‌شده",
  rejected: "رد‌شده"
};

function requestStatusClass(status: string): string {
  if (status === "new") return "bg-tart-gold/20 text-tart-brown";
  if (status === "rejected") return "bg-tart-red/8 text-tart-red-dark";
  if (status === "delivered") return "bg-tart-green/10 text-tart-green";
  return "bg-tart-cream text-tart-charcoal";
}

function parseRequestItems(value: unknown): { name: string; quantity: number; wholesalePrice: number }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const row = entry as Record<string, unknown>;
    const name = String(row.name ?? "").trim();
    const quantity = Number(row.quantity) || 0;
    const wholesalePrice = Number(row.wholesalePrice) || 0;
    return name ? [{ name, quantity, wholesalePrice }] : [];
  });
}

export default async function BakeryDetailPage({ params }: { params: { slug: string } }) {
  await requireAdmin("staff", "bakeries.view");
  const slug = decodeURIComponent(params.slug);

  let bakery: Bakery | null = null;
  let loadError = "";
  try {
    const bakeries = await loadBakeries();
    bakery = bakeries.find((item) => item.slug === slug) ?? null;
  } catch (error) {
    loadError =
      error instanceof Error
        ? error.message
        : "فهرست نانوایی‌های کاشمر بارگذاری نشد؛ فایل data/bakeries.json را بررسی کنید.";
  }
  if (!loadError && !bakery) notFound();

  return (
    <div className="space-y-5">
      <div>
        <Link href="/admin/bakeries" className="text-xs font-bold text-tart-red-dark hover:underline">
          → نانوایی‌های کاشمر
        </Link>
      </div>

      {loadError || !bakery ? (
        <p role="alert" className="rounded-2xl border border-tart-red/20 bg-tart-red/8 p-5 text-sm leading-7 text-tart-red-dark">
          {loadError || "نانوایی پیدا نشد."}
        </p>
      ) : (
        <BakeryDetails bakery={bakery} />
      )}
    </div>
  );
}

async function BakeryDetails({ bakery }: { bakery: Bakery }) {
  const today = tehranToday();
  const now = new Date();
  const todayHours = bakeryTodayHours(bakery, now);
  const openNow = bakeryIsOpenNow(bakery, now);
  const licenseValid = bakeryLicenseValid(bakery, today);

  const supabase = getSupabaseAdmin();
  let requests: B2BRequestRow[] = [];
  let requestsError = "";
  if (!supabase) {
    requestsError = "پایگاه‌داده متصل نیست؛ درخواست‌های B2B این نانوایی نمایش داده نمی‌شوند.";
  } else {
    const { data, error } = await supabase
      .from("b2b_requests")
      .select("id, tracking_code, contact_name, business_name, phone, items, delivery_method, delivery_date, status, created_at")
      .eq("bakery_slug", bakery.slug)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      requestsError = "درخواست‌های B2B این نانوایی بارگذاری نشدند؛ دوباره تلاش کنید.";
    } else {
      requests = (data ?? []) as B2BRequestRow[];
    }
  }
  const pendingCount = requests.filter((request) => request.status === "new").length;

  return (
    <>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-extrabold">{bakery.name}</h1>
          <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${openNow ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
            {openNow ? "باز است" : "بسته است"}
          </span>
          <span className={`rounded-full px-3 py-1 text-[10px] font-bold ${licenseValid ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
            {licenseValid ? "مجوز بهداشتی معتبر" : "مجوز بهداشتی منقضی"}
          </span>
        </div>
        <p dir="ltr" className="mt-1 text-right font-latin text-xs text-tart-muted">/b2b/{bakery.slug}</p>
      </div>

      <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5" aria-labelledby="bakery-info-title">
        <h2 id="bakery-info-title" className="mb-3 text-base font-extrabold">مشخصات نانوایی</h2>
        <dl className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="rounded-xl bg-tart-cream p-3">
            <dt className="text-tart-muted">صاحب نانوایی</dt>
            <dd className="mt-1 font-bold">{bakery.owner}</dd>
          </div>
          <div className="rounded-xl bg-tart-cream p-3">
            <dt className="text-tart-muted">تلفن نانوایی</dt>
            <dd className="mt-1 font-bold">
              <a href={bakeryPhoneHref(bakery.phone)} dir="ltr" className="font-nums hover:text-tart-red-dark">
                {formatBakeryPhone(bakery.phone)}
              </a>
            </dd>
          </div>
          <div className="rounded-xl bg-tart-cream p-3 sm:col-span-2">
            <dt className="text-tart-muted">نشانی</dt>
            <dd className="mt-1 font-bold leading-6">{bakery.address} — {bakery.neighborhood}</dd>
          </div>
          <div className="rounded-xl bg-tart-cream p-3">
            <dt className="text-tart-muted">شناسهٔ بهداشتی و تاریخ انقضا</dt>
            <dd className="mt-1 font-bold">
              <span dir="ltr" className="font-nums">{bakery.healthId}</span> · انقضا {formatJalali(`${bakery.healthExpiry}T12:00:00+03:30`, true)}
            </dd>
          </div>
          <div className="rounded-xl bg-tart-cream p-3">
            <dt className="text-tart-muted">ساعت کاری امروز ({todayHours.label})</dt>
            <dd className="mt-1 font-bold">{formatBakeryHours(todayHours.hours)}</dd>
          </div>
        </dl>
      </section>

      <section className="overflow-hidden rounded-2xl border border-tart-charcoal/6 bg-white" aria-labelledby="bakery-inventory-title">
        <div className="p-5 pb-3">
          <h2 id="bakery-inventory-title" className="text-base font-extrabold">موجودی محصولات</h2>
          <p className="mt-1 text-[11px] leading-6 text-tart-muted">
            موجودی روز، قیمت عمده و ظرفیت عمده‌فروشی هر نان؛ موجودی روز مبنای سفارش‌های عمده‌فروشی است.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-tart-cream text-[11px] text-tart-muted">
              <tr>
                <th scope="col" className="px-5 py-3 font-bold">نان</th>
                <th scope="col" className="px-4 py-3 font-bold">نوع</th>
                <th scope="col" className="px-4 py-3 font-bold">قیمت عمده</th>
                <th scope="col" className="px-4 py-3 font-bold">موجودی روز</th>
                <th scope="col" className="px-4 py-3 font-bold">ظرفیت عمده‌فروشی</th>
                <th scope="col" className="px-4 py-3 font-bold">وضعیت</th>
              </tr>
            </thead>
            <tbody>
              {bakery.products.map((product, index) => (
                <tr key={`${product.bread}-${product.name}-${index}`} className="border-t border-tart-charcoal/6">
                  <td className="px-5 py-3 font-extrabold">{product.name}</td>
                  <td className="px-4 py-3 text-tart-muted">{breadLabel(product.bread)}</td>
                  <td className="px-4 py-3 font-nums">{formatToman(product.wholesalePrice, false)}</td>
                  <td className="px-4 py-3 font-nums font-bold">{faNumber(product.stock)}</td>
                  <td className="px-4 py-3 font-nums">{faNumber(product.wholesaleCapacity)}</td>
                  <td className="px-4 py-3">
                    <StockChip state={productStockState(product)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5" aria-labelledby="bakery-b2b-title">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="bakery-b2b-title" className="text-base font-extrabold">درخواست‌های B2B</h2>
            <p className="mt-1 text-[11px] leading-6 text-tart-muted">درخواست‌های عمده‌فروشی ثبت‌شده برای این نانوایی از فروشگاه.</p>
          </div>
          {pendingCount > 0 && (
            <span className="rounded-full bg-tart-gold/20 px-3 py-1 text-[10px] font-bold text-tart-brown">
              {faNumber(pendingCount)} در انتظار بررسی
            </span>
          )}
        </div>

        {requestsError ? (
          <p role="alert" className="rounded-xl bg-tart-gold/15 p-3 text-xs leading-6 text-tart-brown">{requestsError}</p>
        ) : requests.length === 0 ? (
          <AdminEmptyState
            title="هنوز درخواست عمده‌فروشی برای این نانوایی ثبت نشده است."
            description="درخواست‌های عمده‌فروشی از صفحهٔ همین نانوایی در بخش B2B فروشگاه ثبت می‌شوند."
            action={{ label: "صفحهٔ نانوایی در فروشگاه", href: `/b2b/${encodeURIComponent(bakery.slug)}` }}
          />
        ) : (
          <ul className="space-y-3">
            {requests.map((request) => {
              const items = parseRequestItems(request.items);
              return (
                <li key={request.id} className="rounded-xl border border-tart-charcoal/8 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong dir="ltr" className="font-latin text-sm">{request.tracking_code}</strong>
                    <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${requestStatusClass(request.status)}`}>
                      {requestStatusLabels[request.status] ?? request.status}
                    </span>
                  </div>
                  <p className="mt-2 font-bold">
                    {request.contact_name} · {request.business_name}
                  </p>
                  <p className="text-tart-muted">
                    <a href={`tel:+98${request.phone.replace(/^0/, "")}`} dir="ltr" className="font-nums hover:text-tart-red-dark">
                      {formatBakeryPhone(request.phone)}
                    </a>
                  </p>
                  {items.length > 0 && (
                    <ul className="mt-2 space-y-1 rounded-xl bg-tart-cream p-2.5">
                      {items.map((item, index) => (
                        <li key={`${item.name}-${index}`} className="flex justify-between gap-2">
                          <span>{item.name} × {faNumber(item.quantity)}</span>
                          {item.wholesalePrice > 0 && (
                            <span className="font-nums text-tart-muted">{formatToman(item.wholesalePrice, false)}</span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-2 text-[11px] leading-6 text-tart-muted">
                    {request.delivery_method === "pickup" ? "تحویل حضوری" : "ارسال با پیک"} · روز تحویل {formatJalali(request.delivery_date, true)} · زمان ثبت {formatJalali(request.created_at, true)}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
