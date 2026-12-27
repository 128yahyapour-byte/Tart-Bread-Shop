"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";
import AdminEmptyState from "@/components/admin/AdminEmptyState";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { breadSrcSet } from "@/lib/images";

interface ImageRow {
  id: string;
  url: string;
  alt_text: string | null;
  is_cover: boolean;
  sort_order?: number | null;
}

const MAX_SIZE = 5 * 1024 * 1024;

export default function ImageManager({ productId, images }: { productId: string; images: ImageRow[] }) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [alt, setAlt] = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [altDrafts, setAltDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(images.map((image) => [image.id, image.alt_text ?? ""]))
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<ImageRow | null>(null);
  const ordered = [...images].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));

  useEffect(() => {
    setAltDrafts(Object.fromEntries(images.map((image) => [image.id, image.alt_text ?? ""])));
  }, [images]);

  useEffect(() => () => {
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
  }, [pendingPreview]);

  function resetPending() {
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    setPendingFile(null);
    setPendingPreview(null);
    setAlt("");
  }

  function chooseFile(file: File | null) {
    setStatus(null);
    if (pendingPreview) URL.revokeObjectURL(pendingPreview);
    if (!file) {
      setPendingFile(null);
      setPendingPreview(null);
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPendingFile(null);
      setPendingPreview(null);
      setStatus({ type: "err", text: "فقط تصویر JPG، PNG یا WebP مجاز است." });
      return;
    }
    if (file.size > MAX_SIZE) {
      setPendingFile(null);
      setPendingPreview(null);
      setStatus({ type: "err", text: "حجم تصویر باید کمتر از ۵ مگابایت باشد." });
      return;
    }
    setPendingFile(file);
    setPendingPreview(URL.createObjectURL(file));
  }

  async function upload() {
    if (!pendingFile || uploading) return;
    setUploading(true);
    setStatus(null);
    try {
      const data = new FormData();
      data.append("file", pendingFile);
      const uploadResponse = await fetch("/api/admin/upload", { method: "POST", body: data });
      const uploadResult = await uploadResponse.json();
      if (!uploadResponse.ok || !uploadResult.ok) {
        setStatus({ type: "err", text: uploadResult.message ?? "بارگذاری تصویر ناموفق بود." });
        return;
      }
      const response = await fetch(`/api/admin/products/${productId}/images`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: uploadResult.url,
          alt: alt || pendingFile.name,
          width: uploadResult.width,
          height: uploadResult.height
        })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setStatus({ type: "err", text: result.message ?? "افزودن تصویر به گالری ناموفق بود." });
        return;
      }
      setStatus({ type: "ok", text: result.message ?? "تصویر به گالری اضافه شد." });
      resetPending();
      router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setUploading(false);
    }
  }

  async function patchImage(imageId: string, payload: Record<string, unknown>, fallback: string) {
    if (busyId) return;
    setBusyId(imageId);
    setStatus(null);
    try {
      const response = await fetch(`/api/admin/products/${productId}/images/${imageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      setStatus({ type: result.ok ? "ok" : "err", text: result.message ?? fallback });
      if (result.ok) router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusyId(null);
    }
  }

  async function remove(imageId: string) {
    if (busyId) return;
    if (!(await confirmAction("این تصویر از گالری محصول حذف شود؟"))) return;
    setBusyId(imageId);
    setStatus(null);
    try {
      const response = await fetch(`/api/admin/products/${productId}/images/${imageId}`, { method: "DELETE" });
      const result = await response.json();
      setStatus({ type: result.ok ? "ok" : "err", text: result.message ?? "حذف تصویر ناموفق بود." });
      if (result.ok) router.refresh();
    } catch {
      setStatus({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <h2 className="mb-1 text-base font-extrabold">تصاویر محصول</h2>
      <p className="mb-4 text-[11px] leading-6 text-tart-muted">
        تصاویر JPG، PNG یا WebP هنگام بارگذاری در سرور به WebP ۸۰۰ پیکسل (زیر ۲۰۰ کیلوبایت) و نسخهٔ ۴۸۰ پیکسل برای موبایل تبدیل می‌شوند و فروشگاه با srcset نمایش می‌دهد.
      </p>
      {status && (
        <p role={status.type === "ok" ? "status" : "alert"} className={`mb-3 rounded-xl px-3 py-2 text-xs leading-6 ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}
      {ordered.length === 0 && (
        <AdminEmptyState
          title="هنوز تصویری برای این محصول نیست."
          description="نخستین تصویر، جلد محصول می‌شود؛ JPG، PNG یا WebP تا ۵ مگابایت انتخاب کنید تا خودکار به WebP بهینه شود."
          action={{ label: "انتخاب تصویر", onClick: () => document.getElementById("product-image-input")?.click() }}
        />
      )}
      <div className="mb-4 mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ordered.map((image, index) => (
          <div key={image.id} className="overflow-hidden rounded-xl border border-tart-charcoal/8">
            <button type="button" onClick={() => setPreviewing(image)} className="block w-full" aria-label={`پیش‌نمایش ${image.alt_text ?? "تصویر محصول"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} srcSet={breadSrcSet(image.url)} sizes="160px" alt={image.alt_text ?? ""} className="aspect-square w-full bg-tart-cream object-cover" />
            </button>
            <div className="space-y-2 p-2 text-[10px]">
              <div className="flex items-center justify-between gap-1">
                {image.is_cover ? (
                  <span className="rounded-full bg-tart-green/10 px-2 py-0.5 font-bold text-tart-green">جلد</span>
                ) : (
                  <button type="button" disabled={busyId === image.id} onClick={() => void patchImage(image.id, { isCover: true }, "تنظیم جلد ناموفق بود.")} className="font-bold text-tart-red-dark disabled:opacity-50">
                    جلد کن
                  </button>
                )}
                <div className="flex items-center gap-1">
                  <button type="button" aria-label="جابه‌جایی به بالا" title="جابه‌جایی به بالا" disabled={index === 0 || busyId === image.id} onClick={() => void patchImage(image.id, { move: "up" }, "جابه‌جایی ترتیب ناموفق بود.")} className="rounded-full border border-tart-charcoal/10 px-2 py-0.5 font-bold disabled:opacity-30">
                    ↑
                  </button>
                  <button type="button" aria-label="جابه‌جایی به پایین" title="جابه‌جایی به پایین" disabled={index === ordered.length - 1 || busyId === image.id} onClick={() => void patchImage(image.id, { move: "down" }, "جابه‌جایی ترتیب ناموفق بود.")} className="rounded-full border border-tart-charcoal/10 px-2 py-0.5 font-bold disabled:opacity-30">
                    ↓
                  </button>
                </div>
              </div>
              <label className="block">
                <span className="mb-1 block">متن جایگزین (Alt)</span>
                <input
                  value={altDrafts[image.id] ?? ""}
                  onChange={(event) => setAltDrafts((current) => ({ ...current, [image.id]: event.target.value }))}
                  maxLength={255}
                  placeholder="توضیح فارسی تصویر"
                  className="w-full rounded-lg border border-tart-charcoal/10 bg-tart-cream px-2 py-1.5 text-[10px]"
                />
              </label>
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  disabled={busyId === image.id || (altDrafts[image.id] ?? "") === (image.alt_text ?? "")}
                  onClick={() => void patchImage(image.id, { alt: altDrafts[image.id] ?? "" }, "ذخیرهٔ متن جایگزین ناموفق بود.")}
                  className="font-bold text-tart-charcoal disabled:opacity-40"
                >
                  ذخیره
                </button>
                <button type="button" disabled={busyId === image.id} onClick={() => void remove(image.id)} className="font-bold text-tart-red disabled:opacity-40">
                  حذف
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-tart-charcoal/8 bg-tart-cream/60 p-3">
        <div className="flex flex-wrap items-start gap-3">
          {pendingPreview && (
            <div className="h-24 w-24 overflow-hidden rounded-xl border border-tart-charcoal/10 bg-white">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={pendingPreview} alt="پیش‌نمایش تصویر انتخاب‌شده" className="h-full w-full object-cover" />
            </div>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex items-center gap-2 text-xs font-bold text-[#4a423a]">
              متن جایگزین (Alt):
              <input
                value={alt}
                onChange={(event) => setAlt(event.target.value)}
                maxLength={255}
                className="rounded-xl border border-tart-charcoal/10 bg-white px-3 py-2 text-xs"
                placeholder="توضیح فارسی تصویر"
              />
            </label>
            <label className="cursor-pointer rounded-full bg-tart-charcoal px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-charcoal/90">
              انتخاب تصویر
              <input
                id="product-image-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(event) => {
                  chooseFile(event.target.files?.[0] ?? null);
                  event.target.value = "";
                }}
              />
            </label>
            {pendingFile && (
              <button type="button" disabled={uploading} onClick={() => void upload()} className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50">
                {uploading ? "در حال تبدیل و بارگذاری…" : "بارگذاری و بهینه‌سازی"}
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 text-[10px] leading-5 text-tart-muted">
          JPG/PNG/WebP · حداکثر ۵ مگابایت · {pendingFile ? pendingFile.name : "فایلی انتخاب نشده است"}
        </p>
      </div>

      {previewing && (
        <div role="dialog" aria-modal="true" aria-label="پیش‌نمایش تصویر محصول" className="fixed inset-0 z-50 grid place-items-center bg-tart-charcoal/70 p-5" onClick={() => setPreviewing(null)}>
          <div className="w-full max-w-xl rounded-2xl bg-white p-4" onClick={(event) => event.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewing.url} srcSet={breadSrcSet(previewing.url)} sizes="(min-width: 640px) 40rem, 90vw" alt={previewing.alt_text ?? "پیش‌نمایش تصویر محصول"} className="max-h-[70vh] w-full object-contain" />
            <div className="mt-3 flex items-center justify-between gap-2 text-xs">
              <p className="text-tart-muted">{previewing.alt_text || "متن جایگزین ثبت نشده است."}</p>
              <button type="button" onClick={() => setPreviewing(null)} className="rounded-full bg-tart-charcoal px-4 py-2 font-bold text-white">
                بستن
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
