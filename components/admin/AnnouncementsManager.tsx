"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import JalaliDatePicker, { jalaliDisplayLong, tehranTodayString } from "@/components/ui/JalaliDatePicker";
import { showAdminToast, showUndoToast } from "@/components/admin/AdminToast";
import AdminEmptyState from "@/components/admin/AdminEmptyState";
import { faNumber } from "@/lib/money";
import {
  ANNOUNCEMENT_TEXT_MAX,
  ANNOUNCEMENT_TYPE_LABELS,
  isAnnouncementActive,
  type AnnouncementItem,
  type AnnouncementType
} from "@/lib/announcements";

/**
 * ساخت و ویرایش نوار اطلاعیهٔ فروشگاه از همان صفحهٔ تنظیمات.
 * هر اطلاعیهٔ تازه یا ویرایش‌شده به پایان فهرست می‌رود تا در فروشگاه، اگر چند
 * اطلاعیه هم‌زمان فعال بودند، همین یکی نمایش داده شود.
 */
export default function AnnouncementsManager({ initialItems }: { initialItems: AnnouncementItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState<AnnouncementItem[]>(initialItems);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [type, setType] = useState<AnnouncementType>("info");
  const [startsOn, setStartsOn] = useState(tehranTodayString());
  const [endsOn, setEndsOn] = useState(tehranTodayString());
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const today = tehranTodayString();

  function resetForm() {
    setEditingId(null);
    setText("");
    setType("info");
    setStartsOn(today);
    setEndsOn(today);
    setLink("");
  }

  function startEdit(item: AnnouncementItem) {
    setEditingId(item.id);
    setText(item.text);
    setType(item.type);
    setStartsOn(item.startsOn);
    setEndsOn(item.endsOn);
    setLink(item.link);
    setStatus(null);
  }

  async function persist(nextItems: AnnouncementItem[], successText: string, options?: { silent?: boolean }) {
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch("/api/admin/announcements", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: nextItems })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setStatus({ type: "err", text: result.message ?? "ذخیرهٔ اطلاعیه انجام نشد؛ دوباره تلاش کنید." });
        return false;
      }
      setItems((result.items as AnnouncementItem[]) ?? nextItems);
      if (!options?.silent) setStatus({ type: "ok", text: result.message ?? successText });
      router.refresh();
      return true;
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveItem() {
    if (busy) return;
    const trimmed = text.trim();
    if (!trimmed) {
      setStatus({ type: "err", text: "متن اطلاعیه را بنویسید." });
      return;
    }
    if (endsOn < startsOn) {
      setStatus({ type: "err", text: "تاریخ پایان نمی‌تواند پیش از تاریخ شروع باشد." });
      return;
    }
    const id = editingId ?? (globalThis.crypto?.randomUUID?.() ?? `announcement-${Date.now()}`);
    const item: AnnouncementItem = { id, text: trimmed, type, startsOn, endsOn, link: link.trim() };
    const nextItems = [...items.filter((entry) => entry.id !== editingId), item];
    const ok = await persist(nextItems, "اطلاعیه ذخیره شد.");
    if (ok) resetForm();
  }

  async function removeItem(item: AnnouncementItem) {
    if (busy) return;
    if (!window.confirm("این اطلاعیه پاک شود؟")) return;
    const previousItems = items;
    const nextItems = items.filter((entry) => entry.id !== item.id);
    const ok = await persist(nextItems, "اطلاعیه پاک شد.", { silent: true });
    if (!ok) return;
    if (editingId === item.id) resetForm();
    /* برگرداندن از همان مسیر ذخیرهٔ اطلاعیه‌ها (اعتبارسنجی و audit log سرور) */
    showUndoToast("اطلاعیه پاک شد.", async () => {
      const restored = await persist(previousItems, "اطلاعیه بازگردانده شد.", { silent: true });
      if (restored) showAdminToast("ok", "اطلاعیه بازگردانده شد.");
    });
  }

  return (
    <section
      className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
      aria-labelledby="announcements-title"
    >
      <h2 id="announcements-title" className="text-base font-extrabold">نوار اطلاعیهٔ فروشگاه</h2>
      <p className="mt-1 text-xs leading-6 text-tart-muted">
        یک پیام کوتاه بالای صفحه‌های فروشگاه برای تعطیلی یا مناسبت؛ در بازهٔ انتخاب‌شده دیده می‌شود و بازدیدکننده می‌تواند برای همان نشست ببنددش.
      </p>

      {status && (
        <p
          role={status.type === "ok" ? "status" : "alert"}
          className={`mt-3 rounded-xl px-4 py-3 text-xs leading-6 ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
        >
          {status.text}
        </p>
      )}

      <div className="mt-4">
        <h3 className="text-xs font-bold text-tart-muted">اطلاعیه‌های ساخته‌شده</h3>
        {items.length ? (
          <ul className="mt-2 space-y-2">
            {items.map((item) => {
              const active = isAnnouncementActive(item, today);
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-tart-charcoal/8 bg-tart-cream/60 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${item.type === "warning" ? "bg-tart-red/10 text-tart-red-dark" : "bg-tart-gold/20 text-tart-brown"}`}
                      >
                        {ANNOUNCEMENT_TYPE_LABELS[item.type]}
                      </span>
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${active ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/6 text-tart-muted"}`}>
                        {active ? "فعال امروز" : "خارج از بازه"}
                      </span>
                      <span className="text-[11px] text-tart-muted">
                        {jalaliDisplayLong(item.startsOn)} تا {jalaliDisplayLong(item.endsOn)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm leading-7">{item.text}</p>
                    {item.link && <p className="mt-1 font-latin text-[11px] text-tart-muted" dir="ltr">{item.link}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      disabled={busy}
                      className="min-h-11 rounded-full border border-tart-charcoal/12 bg-white px-4 text-xs font-bold transition hover:border-tart-red/40 disabled:opacity-50"
                    >
                      ویرایش
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeItem(item)}
                      disabled={busy}
                      className="min-h-11 rounded-full border border-tart-red/25 bg-white px-4 text-xs font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:opacity-50"
                    >
                      حذف
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="mt-2">
            <AdminEmptyState
              title="هنوز اطلاعیه‌ای ساخته نشده است."
              description="با ساخت اطلاعیه، نوار اطلاع‌رسانی بالای صفحه‌های فروشگاه در بازهٔ انتخابی نمایش داده می‌شود."
              action={{ label: "ساخت اطلاعیه", href: "#announcement-form" }}
            />
          </div>
        )}
      </div>

      <form
        id="announcement-form"
        className="mt-5 scroll-mt-24 rounded-xl border border-tart-charcoal/8 bg-tart-cream/40 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void saveItem();
        }}
      >
        <h3 className="text-xs font-bold">{editingId ? "ویرایش اطلاعیه" : "اطلاعیهٔ تازه"}</h3>

        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs font-bold">متن اطلاعیه</span>
          <textarea
            rows={2}
            maxLength={ANNOUNCEMENT_TEXT_MAX}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="مثلاً: پنجشنبه ۱۰ دی تعطیل است؛ سفارش‌های همین روز به جمعه منتقل می‌شود."
            className="w-full rounded-xl border border-tart-charcoal/10 bg-white px-3.5 py-2.5 text-sm leading-7"
          />
          <small className="mt-1 block text-[10px] text-tart-muted">
            {faNumber(text.trim().length)} از {faNumber(ANNOUNCEMENT_TEXT_MAX)} نویسه
          </small>
        </label>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold">نوع</span>
            <select
              value={type}
              onChange={(event) => setType(event.target.value === "warning" ? "warning" : "info")}
              className="w-full rounded-xl border border-tart-charcoal/10 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="info">{ANNOUNCEMENT_TYPE_LABELS.info}</option>
              <option value="warning">{ANNOUNCEMENT_TYPE_LABELS.warning}</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold">از تاریخ</span>
            <JalaliDatePicker
              value={startsOn}
              onChange={(value) => {
                setStartsOn(value);
                if (endsOn < value) setEndsOn(value);
              }}
              ariaLabel="تاریخ شروع نمایش"
              className="w-full rounded-xl border border-tart-charcoal/10 bg-white px-3.5 py-2.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold">تا تاریخ</span>
            <JalaliDatePicker
              value={endsOn}
              onChange={setEndsOn}
              min={startsOn}
              ariaLabel="تاریخ پایان نمایش"
              className="w-full rounded-xl border border-tart-charcoal/10 bg-white px-3.5 py-2.5 text-sm"
            />
          </label>
        </div>

        <label className="mt-3 block">
          <span className="mb-1.5 block text-xs font-bold">پیوند اختیاری به صفحهٔ داخلی</span>
          <input
            type="text"
            dir="ltr"
            value={link}
            onChange={(event) => setLink(event.target.value)}
            placeholder="/schedule"
            className="w-full rounded-xl border border-tart-charcoal/10 bg-white px-3.5 py-2.5 font-latin text-left text-sm"
          />
          <small className="mt-1 block text-[10px] text-tart-muted">خالی بگذارید تا نوار بدون پیوند باشد.</small>
        </label>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={busy}
            className="rounded-full bg-tart-red px-6 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-60"
          >
            {busy ? "در حال ذخیره…" : editingId ? "ذخیرهٔ تغییر" : "افزودن اطلاعیه"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              disabled={busy}
              className="min-h-11 rounded-full border border-tart-charcoal/12 bg-white px-5 text-xs font-bold disabled:opacity-50"
            >
              انصراف
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
