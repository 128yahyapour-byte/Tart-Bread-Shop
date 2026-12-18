"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatJalali } from "@/lib/jalali";
import JalaliDatePicker from "@/components/ui/JalaliDatePicker";
import { faNumber } from "@/lib/money";
import { QUALITY_SCORE_FIELDS, QUALITY_SCORE_VALUES, type QualityCheck, type QualityScoreKey } from "@/lib/quality";

export type QualityProduct = { id: string; name: string };

type Notice = { type: "ok" | "err"; text: string };
type ScoreDraft = Record<QualityScoreKey, string>;

const emptyDraft: ScoreDraft = {
  bake_score: "",
  salt_score: "",
  texture_score: "",
  weight_score: ""
};

const fieldLabels: Record<QualityScoreKey, string> = {
  bake_score: "پخت و رنگ",
  salt_score: "نمک",
  texture_score: "بافت",
  weight_score: "وزن"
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

function faAverage(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return value.toLocaleString("fa-IR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

function draftFromCheck(check: QualityCheck): ScoreDraft {
  return {
    bake_score: String(check.bake_score),
    salt_score: String(check.salt_score),
    texture_score: String(check.texture_score),
    weight_score: String(check.weight_score)
  };
}

export default function QualityManager({
  initialDate,
  products,
  productsError
}: {
  initialDate: string;
  products: QualityProduct[];
  productsError: string | null;
}) {
  const [date, setDate] = useState(initialDate);
  const [checks, setChecks] = useState<QualityCheck[]>([]);
  const [averageScore, setAverageScore] = useState<number | null>(null);
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [scores, setScores] = useState<ScoreDraft>(emptyDraft);
  const [note, setNote] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError("");
    setChecks([]);
    setAverageScore(null);
    setCount(0);
    fetch(`/api/admin/quality?date=${encodeURIComponent(date)}`, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok || !result.ok) {
          throw new Error(result.message ?? "خواندن کنترل‌های کیفیت این روز انجام نشد.");
        }
        setChecks((result.checks ?? []) as QualityCheck[]);
        setAverageScore(result.averageScore === null || result.averageScore === undefined ? null : Number(result.averageScore));
        setCount(Number(result.count) || 0);
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setLoadError(error instanceof Error ? error.message : "خواندن کنترل‌های کیفیت این روز انجام نشد.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [date, reloadKey]);

  function resetForm(keepProduct = true) {
    setEditingId(null);
    setScores(emptyDraft);
    setNote("");
    if (!keepProduct) setProductId(products[0]?.id ?? "");
  }

  function startEdit(check: QualityCheck) {
    setEditingId(check.id);
    setProductId(check.product_id);
    setScores(draftFromCheck(check));
    setNote(check.note ?? "");
    setNotice({ type: "ok", text: `ویرایش کنترل کیفیت «${check.product_name}»؛ امتیازها را تغییر دهید و ذخیره کنید.` });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setNotice(null);
    if (!productId) {
      setNotice({ type: "err", text: "محصول را انتخاب کنید." });
      return;
    }
    const parsedScores = {} as Record<QualityScoreKey, number>;
    for (const field of QUALITY_SCORE_FIELDS) {
      const raw = scores[field.key].trim();
      const value = Number(raw);
      if (raw === "" || !Number.isFinite(value) || !Number.isInteger(value) || value < 1 || value > 5) {
        setNotice({ type: "err", text: `امتیاز «${fieldLabels[field.key]}» را بین ۱ تا ۵ انتخاب کنید.` });
        return;
      }
      parsedScores[field.key] = value;
    }
    if (note.trim().length > 500) {
      setNotice({ type: "err", text: "یادداشت طولانی است؛ حداکثر ۵۰۰ نویسه." });
      return;
    }

    setSaving(true);
    try {
      const payload = editingId
        ? { ...parsedScores, note: note.trim() }
        : { date, productId, ...parsedScores, note: note.trim() };
      const response = await fetch(editingId ? `/api/admin/quality/${encodeURIComponent(editingId)}` : "/api/admin/quality", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setNotice({ type: "err", text: result.message ?? "ثبت کنترل کیفیت انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      setNotice({ type: "ok", text: result.message ?? "کنترل کیفیت ثبت شد." });
      resetForm(false);
      setReloadKey((value) => value + 1);
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-bold text-tart-red-dark">کنترل کیفیت روزانه</p>
        <h1 className="mt-1 text-2xl font-extrabold">کنترل کیفیت نان</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-tart-muted">
          برای هر محصول فعال در هر روز تهران یک کنترل کیفیت ثبت کنید؛ امتیاز هر مورد از ۱ تا ۵ است و ردیف همان روز را می‌توانید ویرایش کنید.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr]">
        <label className="block rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">روز تهران</span>
          <JalaliDatePicker
            value={date}
            onChange={(value) => {
              setDate(value);
              setNotice(null);
              resetForm();
            }}
            className={`${inputClass} text-left font-nums`}
            ariaLabel="انتخاب روز کنترل کیفیت"
          />
          <span className="mt-2 block text-[11px] text-tart-muted">{date ? dateLabel(date) : "روز را انتخاب کنید"}</span>
        </label>
        <article className="rounded-2xl border border-tart-red/15 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">میانگین امتیاز روز</p>
          <p className="mt-2 font-nums text-2xl font-extrabold text-tart-red-dark">
            {faAverage(averageScore)} <span className="text-sm font-bold">از ۵</span>
          </p>
        </article>
        <article className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
          <p className="text-xs font-bold text-tart-muted">کنترل‌های ثبت‌شده</p>
          <p className="mt-2 font-nums text-2xl font-extrabold">
            {faNumber(count)} <span className="text-sm font-bold">مورد</span>
          </p>
        </article>
      </div>

      {notice && (
        <p
          role={notice.type === "err" ? "alert" : "status"}
          aria-live="polite"
          className={`rounded-xl px-4 py-3 text-sm leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
        >
          {notice.text}
        </p>
      )}
      {productsError && (
        <p role="alert" className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          {productsError}
        </p>
      )}

      <form onSubmit={(event) => void save(event)} className="space-y-4 rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">{editingId ? "ویرایش کنترل کیفیت" : "ثبت کیفیت تازه"}</h2>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                resetForm();
                setNotice(null);
              }}
              className="rounded-full border border-tart-charcoal/10 px-4 py-1.5 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
            >
              انصراف از ویرایش
            </button>
          )}
        </div>
        <label className="block">
          <span className={labelClass}>محصول</span>
          <select
            value={productId}
            onChange={(event) => {
              setProductId(event.target.value);
              setNotice(null);
            }}
            className={inputClass}
            disabled={!products.length || Boolean(editingId)}
            required
          >
            <option value="">انتخاب محصول…</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>{product.name}</option>
            ))}
            {editingId && !products.some((product) => product.id === productId) && (
              <option value={productId}>{checks.find((check) => check.id === editingId)?.product_name ?? "محصول نامشخص"}</option>
            )}
          </select>
          {!products.length && <small className="mt-1 block text-xs text-tart-muted">محصول فعالی برای ثبت کنترل کیفیت وجود ندارد.</small>}
        </label>
        <fieldset>
          <legend className={labelClass}>امتیازها (۱ تا ۵)</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {QUALITY_SCORE_FIELDS.map((field) => (
              <label key={field.key} className="block">
                <span className={labelClass}>{field.label}</span>
                <select
                  value={scores[field.key]}
                  onChange={(event) => {
                    setScores((current) => ({ ...current, [field.key]: event.target.value }));
                    setNotice(null);
                  }}
                  className={inputClass}
                  aria-label={`امتیاز ${field.label}`}
                  required
                >
                  <option value="">امتیاز…</option>
                  {QUALITY_SCORE_VALUES.map((value) => (
                    <option key={value} value={String(value)}>{faNumber(value)}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block">
          <span className={labelClass}>یادداشت (اختیاری)</span>
          <input
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setNotice(null);
            }}
            maxLength={500}
            className={inputClass}
            placeholder="مثلاً: رنگ روی نان کمی تیره بود"
          />
        </label>
        <button
          type="submit"
          disabled={saving || !products.length}
          className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-50"
        >
          {saving ? "در حال ذخیره…" : editingId ? "ذخیرهٔ ویرایش" : "ثبت کیفیت"}
        </button>
      </form>

      <section
        className="overflow-hidden rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        aria-labelledby="quality-list-title"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-tart-charcoal/8 p-4">
          <div>
            <h2 id="quality-list-title" className="text-base font-extrabold">کنترل‌های {date ? dateLabel(date) : "این روز"}</h2>
            <p className="mt-1 text-xs text-tart-muted">برای هر محصول یک کنترل کیفیت در روز</p>
          </div>
          <span className="rounded-full bg-tart-cream px-3 py-1 text-xs font-bold text-tart-muted">{faNumber(count)} مورد</span>
        </div>

        {loading ? (
          <p role="status" className="p-8 text-center text-sm text-tart-muted">در حال خواندن کنترل‌های کیفیت این روز…</p>
        ) : loadError ? (
          <p role="alert" className="m-4 rounded-xl border border-tart-red/20 bg-tart-red/5 p-4 text-sm leading-7 text-tart-red-dark">{loadError}</p>
        ) : checks.length === 0 ? (
          <p className="p-10 text-center text-sm leading-7 text-tart-muted">
            برای این روز هنوز کنترل کیفی ثبت نشده است؛ از فرم بالا اولین کنترل را ثبت کنید.
          </p>
        ) : (
          <ul className="divide-y divide-tart-charcoal/8">
            {checks.map((check) => (
              <li key={check.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="text-sm">{check.product_name}</strong>
                      <span className="rounded-full bg-tart-gold/15 px-2.5 py-1 text-[10px] font-bold text-tart-brown">
                        میانگین {faAverage(check.average)} از ۵
                      </span>
                    </div>
                    <dl className="mt-2 flex flex-wrap gap-2">
                      {QUALITY_SCORE_FIELDS.map((field) => (
                        <div key={field.key} className="rounded-xl bg-tart-cream px-3 py-1.5 text-[11px]">
                          <dt className="inline text-tart-muted">{field.label}: </dt>
                          <dd className="inline font-nums font-bold">{faNumber(check[field.key])}</dd>
                        </div>
                      ))}
                    </dl>
                    {check.note && <p className="mt-2 text-xs leading-6 text-tart-muted">{check.note}</p>}
                  </div>
                  <div className="flex items-center gap-3">
                    <time dateTime={check.updated_at ?? check.created_at} className="font-nums text-xs text-tart-muted">
                      {tehranTime(check.updated_at ?? check.created_at)}
                    </time>
                    <button
                      type="button"
                      onClick={() => startEdit(check)}
                      aria-label={`ویرایش کنترل کیفیت ${check.product_name}`}
                      className="rounded-full border border-tart-charcoal/15 px-3 py-1.5 text-[11px] font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark"
                    >
                      ویرایش
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
