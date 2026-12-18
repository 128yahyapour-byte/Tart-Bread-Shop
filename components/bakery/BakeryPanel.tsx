"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { formatJalali } from "@/lib/jalali";
import { faNumber, formatToman } from "@/lib/money";
import {
  B2B_ACTION_LABELS,
  B2B_STATUS_CHIP_CLASSES,
  B2B_STATUS_LABELS,
  allowedB2BActions,
  type B2BAction,
  type B2BStatus
} from "@/lib/b2b-status";

/**
 * داشبورد پنل هر نانوایی: کارت بالا با نام، چیپ باز/بسته و ساعت کاری امروز؛
 * سه کارت خلاصه؛ درخواست‌های عمدهٔ تازه با پذیرش و رد؛ روند وضعیت سفارش‌ها؛
 * ویرایشگر فشردهٔ موجودی؛ ساعت کاری هفتگی؛ تاریخچهٔ سفارش‌ها. در موبایل همه
 * چیز روی هم می‌نشیند.
 */

export interface PanelBakery {
  slug: string;
  name: string;
  owner: string;
  todayLabel: string;
  todayHoursText: string;
  openNow: boolean;
  hours: Record<string, { open: boolean; start: string; end: string }>;
}

export interface PanelProduct {
  name: string;
  breadLabel: string;
  stock: number;
  wholesaleCapacity: number;
  wholesalePrice: number;
}

export interface PanelRequest {
  id: string;
  trackingCode: string;
  contactName: string;
  businessName: string;
  items: { name: string; quantity: number }[];
  deliveryMethod: "pickup" | "courier";
  deliveryDate: string;
  status: B2BStatus;
  createdAt: string;
}

type Notice = { type: "ok" | "err"; text: string };

const DAYS = [
  { id: "shanbe", label: "شنبه" },
  { id: "yekshanbe", label: "یکشنبه" },
  { id: "doshanbe", label: "دوشنبه" },
  { id: "seshanbe", label: "سه‌شنبه" },
  { id: "chaharshanbe", label: "چهارشنبه" },
  { id: "panjshanbe", label: "پنجشنبه" },
  { id: "jome", label: "جمعه" }
] as const;

const PIPELINE: B2BStatus[] = ["accepted", "preparing", "ready", "shipped"];

const cardClass = "rounded-2xl border border-tart-charcoal/10 bg-white p-5 shadow-sm";
const chipClass = "inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold";
const inputClass =
  "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-sm outline-none focus:border-tart-red/60";

function deliveryLabel(method: "pickup" | "courier"): string {
  return method === "courier" ? "ارسال با پیک" : "دریافت حضوری";
}

export default function BakeryPanel({
  bakery,
  products,
  requests,
  dbError,
  today,
  todayFa
}: {
  bakery: PanelBakery;
  products: PanelProduct[];
  requests: PanelRequest[];
  dbError: string | null;
  today: string;
  todayFa: string;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<Notice | null>(null);
  const [pendingRequest, setPendingRequest] = useState<string | null>(null);
  const [savingLogout, setSavingLogout] = useState(false);

  const [stocks, setStocks] = useState(products.map((product) => product.stock));
  const [pendingStock, setPendingStock] = useState<string | null>(null);
  useEffect(() => {
    setStocks(products.map((product) => product.stock));
  }, [products]);

  const [hours, setHours] = useState(bakery.hours);
  const [savingHours, setSavingHours] = useState(false);
  useEffect(() => {
    setHours(bakery.hours);
  }, [bakery.hours]);

  const newRequests = requests.filter((item) => item.status === "new");
  const activeOrders = requests.filter(
    (item) => PIPELINE.includes(item.status) || item.status === "delivered"
  );
  const todayOrders = activeOrders.filter((item) => item.deliveryDate === today);
  const history = requests.filter((item) => item.status === "rejected" || item.status === "delivered");
  const inStockCount = products.filter((product, index) => stocks[index] > 0).length;

  async function changeStatus(id: string, action: B2BAction) {
    if (action === "reject" && !window.confirm("این درخواست عمده‌فروشی رد شود؟")) return;
    setPendingRequest(`${id}:${action}`);
    setNotice(null);
    try {
      const response = await fetch("/api/bakery/requests/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ثبت وضعیت انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "وضعیت ثبت شد." });
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ثبت وضعیت انجام نشد." });
    } finally {
      setPendingRequest(null);
    }
  }

  async function changeStock(product: PanelProduct, index: number, delta: number) {
    const next = Math.max(0, stocks[index] + delta);
    if (next === stocks[index]) return;
    setStocks((values) => values.map((value, position) => (position === index ? next : value)));
    setPendingStock(product.name);
    setNotice(null);
    try {
      const response = await fetch("/api/bakery/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product: product.name, stock: next })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ذخیرهٔ موجودی انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "موجودی ذخیره شد." });
    } catch (error) {
      setStocks((values) => values.map((value, position) => (position === index ? product.stock : value)));
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ذخیرهٔ موجودی انجام نشد." });
    } finally {
      setPendingStock(null);
    }
  }

  async function saveHours() {
    setSavingHours(true);
    setNotice(null);
    try {
      const response = await fetch("/api/bakery/hours", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ hours })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ذخیرهٔ ساعت‌ها انجام نشد.");
      setNotice({ type: "ok", text: result.message ?? "ساعت‌های کاری ذخیره شد." });
      router.refresh();
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ذخیرهٔ ساعت‌ها انجام نشد." });
    } finally {
      setSavingHours(false);
    }
  }

  async function logout() {
    setSavingLogout(true);
    try {
      await fetch("/api/bakery/logout", { method: "POST" });
      router.refresh();
    } catch {
      setSavingLogout(false);
    }
  }

  return (
    <main className="min-h-[100dvh] bg-tart-cream px-4 py-6">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-5">
        {/* کارت بالا: نام نانوایی، باز/بسته و ساعت کاری امروز */}
        <section className={cardClass}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="mb-2 inline-flex rounded-full bg-tart-red px-3 py-1 text-[10px] font-extrabold text-tart-cream">
                نان تارت کاشمر
              </span>
              <h1 className="text-xl font-extrabold text-tart-charcoal">{bakery.name}</h1>
              <p className="mt-1 text-xs text-tart-muted">مدیریت: {bakery.owner}</p>
            </div>
            <div className="text-left">
              <span
                className={`inline-flex rounded-full px-3 py-1 text-[11px] font-extrabold ${
                  bakery.openNow ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"
                }`}
              >
                {bakery.openNow ? "باز است" : "بسته است"}
              </span>
              <p className="mt-2 text-xs text-tart-muted">
                ساعت کاری {bakery.todayLabel}: <b className="text-tart-brown">{bakery.todayHoursText}</b>
              </p>
            </div>
            <button
              type="button"
              onClick={logout}
              disabled={savingLogout}
              className="rounded-xl border border-tart-charcoal/15 px-3 py-2 text-[11px] font-bold text-tart-brown hover:bg-tart-wheat disabled:opacity-60"
            >
              خروج
            </button>
          </div>
        </section>

        {/* سه کارت خلاصه */}
        <section className="grid grid-cols-3 gap-3">
          {[
            { label: "درخواست‌های تازه", value: newRequests.length },
            { label: "محصولات موجود", value: inStockCount },
            { label: "سفارش‌های امروز", value: todayOrders.length }
          ].map((item) => (
            <div key={item.label} className={cardClass}>
              <p className="font-nums text-2xl font-extrabold text-tart-red">{faNumber(item.value)}</p>
              <p className="mt-1 text-[11px] font-bold text-tart-muted">{item.label}</p>
            </div>
          ))}
        </section>

        {notice ? (
          <p
            className={`rounded-xl px-3 py-2 text-xs font-bold ${
              notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/10 text-tart-red-dark"
            }`}
          >
            {notice.text}
          </p>
        ) : null}

        {dbError ? (
          <p className="rounded-xl bg-tart-red/10 px-3 py-2 text-xs font-bold text-tart-red-dark">{dbError}</p>
        ) : null}

        {/* درخواست‌های عمدهٔ تازه */}
        <section className={cardClass}>
          <h2 className="mb-3 text-sm font-extrabold text-tart-charcoal">درخواست‌های عمدهٔ تازه</h2>
          {newRequests.length === 0 ? (
            <p className="py-4 text-center text-xs text-tart-muted">درخواست تازه‌ای برای نانوایی شما نیست.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {newRequests.map((item) => (
                <li key={item.id} className="rounded-xl border border-tart-charcoal/10 bg-tart-cream p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-extrabold text-tart-charcoal">
                      {item.contactName} <span className="text-tart-muted">— {item.businessName}</span>
                    </p>
                    <span className={chipClass}>{formatJalali(item.createdAt, true)}</span>
                  </div>
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tart-brown">
                    {item.items.map((line) => (
                      <li key={line.name}>
                        {line.name} <b className="font-nums">× {faNumber(line.quantity)}</b>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-tart-muted">
                    <span>{deliveryLabel(item.deliveryMethod)}</span>
                    <span>تحویل: {formatJalali(`${item.deliveryDate}T12:00:00+03:30`, true)}</span>
                    <span dir="ltr" className="font-latin">{item.trackingCode}</span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => changeStatus(item.id, "accept")}
                      disabled={pendingRequest !== null}
                      className="flex-1 rounded-xl bg-tart-red px-3 py-2.5 text-xs font-extrabold text-tart-cream transition hover:bg-tart-red-dark disabled:opacity-60"
                    >
                      {pendingRequest === `${item.id}:accept` ? "در حال ثبت…" : "پذیرفتن"}
                    </button>
                    <button
                      type="button"
                      onClick={() => changeStatus(item.id, "reject")}
                      disabled={pendingRequest !== null}
                      className="flex-1 rounded-xl border border-tart-charcoal/15 px-3 py-2.5 text-xs font-extrabold text-tart-brown hover:bg-tart-wheat disabled:opacity-60"
                    >
                      رد کردن
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* سفارش‌های در روند آماده‌سازی */}
        <section className={cardClass}>
          <h2 className="mb-3 text-sm font-extrabold text-tart-charcoal">
            سفارش‌های امروز و در روند آماده‌سازی
          </h2>
          {activeOrders.length === 0 ? (
            <p className="py-4 text-center text-xs text-tart-muted">سفارشی در روند آماده‌سازی نیست.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {activeOrders.map((item) => (
                <li
                  key={item.id}
                  className={`rounded-xl border p-3.5 ${
                    item.deliveryDate === today ? "border-tart-red/30 bg-tart-red/5" : "border-tart-charcoal/10 bg-tart-cream"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-extrabold text-tart-charcoal">
                      {item.contactName} <span className="text-tart-muted">— {item.businessName}</span>
                    </p>
                    <span className={`${chipClass} ${B2B_STATUS_CHIP_CLASSES[item.status]}`}>
                      {B2B_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-tart-brown">
                    {item.items.map((line) => (
                      <li key={line.name}>
                        {line.name} <b className="font-nums">× {faNumber(line.quantity)}</b>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-tart-muted">
                    <span>{deliveryLabel(item.deliveryMethod)}</span>
                    <span>تحویل: {formatJalali(`${item.deliveryDate}T12:00:00+03:30`, true)}</span>
                    <span dir="ltr" className="font-latin">{item.trackingCode}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {allowedB2BActions(item.status).map((action) => (
                      <button
                        key={action}
                        type="button"
                        onClick={() => changeStatus(item.id, action)}
                        disabled={pendingRequest !== null}
                        className={`rounded-xl px-3 py-2 text-xs font-extrabold transition disabled:opacity-60 ${
                          action === "reject"
                            ? "border border-tart-charcoal/15 text-tart-brown hover:bg-tart-wheat"
                            : "bg-tart-red text-tart-cream hover:bg-tart-red-dark"
                        }`}
                      >
                        {pendingRequest === `${item.id}:${action}` ? "در حال ثبت…" : B2B_ACTION_LABELS[action]}
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* ویرایشگر فشردهٔ موجودی محصولات */}
        <section className={cardClass}>
          <h2 className="mb-1 text-sm font-extrabold text-tart-charcoal">موجودی محصولات</h2>
          <p className="mb-3 text-[11px] text-tart-muted">
            تغییر موجودی بی‌درنگ در صفحهٔ عمده‌فروشی /b2b و پنل مدیریت دیده می‌شود.
          </p>
          <ul className="flex flex-col divide-y divide-tart-charcoal/8">
            {products.map((product, index) => (
              <li key={product.name} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-extrabold text-tart-charcoal">{product.name}</p>
                  <p className="mt-0.5 text-[10px] text-tart-muted">
                    {product.breadLabel} · قیمت عمده {formatToman(product.wholesalePrice)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label={`کم‌کردن موجودی ${product.name}`}
                    onClick={() => changeStock(product, index, -1)}
                    disabled={pendingStock !== null}
                    className="h-9 w-9 rounded-xl border border-tart-charcoal/15 text-base font-extrabold text-tart-brown hover:bg-tart-wheat disabled:opacity-60"
                  >
                    −
                  </button>
                  <span className="font-nums w-12 text-center text-sm font-extrabold text-tart-charcoal">
                    {faNumber(stocks[index])}
                  </span>
                  <button
                    type="button"
                    aria-label={`زیادکردن موجودی ${product.name}`}
                    onClick={() => changeStock(product, index, 1)}
                    disabled={pendingStock !== null}
                    className="h-9 w-9 rounded-xl bg-tart-red text-base font-extrabold text-tart-cream hover:bg-tart-red-dark disabled:opacity-60"
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* ساعت کاری هفتگی */}
        <section className={cardClass}>
          <h2 className="mb-1 text-sm font-extrabold text-tart-charcoal">ساعت کاری هفتگی</h2>
          <p className="mb-3 text-[11px] text-tart-muted">
            ساعت‌های به‌روزشده بی‌درنگ در /b2b و پنل مدیریت نشان داده می‌شوند.
          </p>
          <div className="flex flex-col gap-2.5">
            {DAYS.map((day) => {
              const value = hours[day.id] ?? { open: false, start: "", end: "" };
              return (
                <div
                  key={day.id}
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-tart-charcoal/10 bg-tart-cream p-2.5"
                >
                  <label className="flex min-w-24 items-center gap-2 text-xs font-bold text-tart-brown">
                    <input
                      type="checkbox"
                      checked={value.open}
                      onChange={(event) =>
                        setHours((current) => ({
                          ...current,
                          [day.id]: { ...value, open: event.target.checked }
                        }))
                      }
                      className="h-4 w-4 accent-[#D92626]"
                    />
                    {day.label}
                  </label>
                  <input
                    type="time"
                    aria-label={`ساعت شروع ${day.label}`}
                    value={value.start}
                    onChange={(event) =>
                      setHours((current) => ({
                        ...current,
                        [day.id]: { ...value, start: event.target.value }
                      }))
                    }
                    disabled={!value.open}
                    className={`${inputClass} w-28 disabled:opacity-40`}
                    dir="ltr"
                  />
                  <span className="text-[10px] text-tart-muted">تا</span>
                  <input
                    type="time"
                    aria-label={`ساعت پایان ${day.label}`}
                    value={value.end}
                    onChange={(event) =>
                      setHours((current) => ({
                        ...current,
                        [day.id]: { ...value, end: event.target.value }
                      }))
                    }
                    disabled={!value.open}
                    className={`${inputClass} w-28 disabled:opacity-40`}
                    dir="ltr"
                  />
                </div>
              );
            })}
          </div>
          <button
            type="button"
            onClick={saveHours}
            disabled={savingHours}
            className="mt-4 w-full rounded-xl bg-tart-red px-4 py-3 text-sm font-extrabold text-tart-cream transition hover:bg-tart-red-dark disabled:opacity-60 sm:w-auto"
          >
            {savingHours ? "در حال ذخیره…" : "ذخیرهٔ ساعت‌های کاری"}
          </button>
        </section>

        {/* تاریخچهٔ سفارش‌ها */}
        <section className={cardClass}>
          <h2 className="mb-3 text-sm font-extrabold text-tart-charcoal">تاریخچهٔ سفارش‌ها</h2>
          {history.length === 0 ? (
            <p className="py-4 text-center text-xs text-tart-muted">هنوز سفارشی تحویل یا رد نشده است.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-tart-charcoal/8">
              {history.slice(0, 30).map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-tart-charcoal">
                      {item.contactName} — {item.businessName}
                    </p>
                    <p className="mt-0.5 text-[10px] text-tart-muted">
                      {item.items.map((line) => `${line.name} × ${faNumber(line.quantity)}`).join(" · ")}
                    </p>
                    <p className="mt-0.5 text-[10px] text-tart-muted">
                      تحویل: {formatJalali(`${item.deliveryDate}T12:00:00+03:30`, true)}
                      <span dir="ltr" className="font-latin"> · {item.trackingCode}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={chipClass}>{formatJalali(item.createdAt, true)}</span>
                    <span className={`${chipClass} ${B2B_STATUS_CHIP_CLASSES[item.status]}`}>
                      {B2B_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="pb-4 text-center text-[10px] text-tart-muted">
          تاریخ امروز تهران: {todayFa}
        </p>
      </div>
    </main>
  );
}
