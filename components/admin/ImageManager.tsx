"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface ImageRow {
  id: string;
  url: string;
  alt_text: string | null;
  is_cover: boolean;
}

export default function ImageManager({ productId, images }: { productId: string; images: ImageRow[] }) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [alt, setAlt] = useState("");

  async function upload(file: File) {
    setUploading(true);
    setStatus(null);
    const data = new FormData();
    data.append("file", file);
    const uploadResponse = await fetch("/api/admin/upload", { method: "POST", body: data });
    const uploadResult = await uploadResponse.json();
    if (!uploadResult.ok) {
      setUploading(false);
      setStatus({ type: "err", text: uploadResult.message });
      return;
    }
    const response = await fetch(`/api/admin/products/${productId}/images`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: uploadResult.url, alt: alt || file.name })
    });
    const result = await response.json();
    setUploading(false);
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) {
      setAlt("");
      router.refresh();
    }
  }

  async function setCover(imageId: string) {
    const response = await fetch(`/api/admin/products/${productId}/images/${imageId}`, { method: "PATCH" });
    const result = await response.json();
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) router.refresh();
  }

  async function remove(imageId: string) {
    if (!window.confirm("این تصویر حذف شود؟")) return;
    const response = await fetch(`/api/admin/products/${productId}/images/${imageId}`, { method: "DELETE" });
    const result = await response.json();
    setStatus({ type: result.ok ? "ok" : "err", text: result.message });
    if (result.ok) router.refresh();
  }

  return (
    <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <h2 className="mb-4 text-base font-extrabold">تصاویر محصول</h2>
      {status && (
        <p role="status" className={`mb-3 rounded-xl px-3 py-2 text-xs ${status.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {status.text}
        </p>
      )}
      {images.length === 0 && (
        <p className="rounded-xl border border-dashed border-tart-charcoal/15 p-4 text-center text-xs text-tart-muted">
          هنوز تصویری ندارید؛ نخستین تصویر، جلد محصول می‌شود.
        </p>
      )}
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {images.map((image) => (
          <div key={image.id} className="overflow-hidden rounded-xl border border-tart-charcoal/8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt={image.alt_text ?? ""} className="aspect-square w-full object-cover" />
            <div className="flex items-center justify-between gap-1 p-2 text-[10px]">
              {image.is_cover ? (
                <span className="rounded-full bg-tart-green/10 px-2 py-0.5 font-bold text-tart-green">جلد</span>
              ) : (
                <button type="button" onClick={() => void setCover(image.id)} className="font-bold text-tart-red-dark">
                  جلد کن
                </button>
              )}
              <button type="button" onClick={() => void remove(image.id)} className="font-bold text-tart-red">
                حذف
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs font-bold text-[#4a423a]">
          متن جایگزین (Alt):
          <input
            value={alt}
            onChange={(event) => setAlt(event.target.value)}
            className="rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-xs"
            placeholder="توضیح فارسی تصویر"
          />
        </label>
        <label className="cursor-pointer rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark">
          {uploading ? "در حال بارگذاری…" : "بارگذاری تصویر"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void upload(file);
              event.target.value = "";
            }}
          />
        </label>
        <span className="text-[10px] text-tart-muted">JPG/PNG/WebP/AVIF · حداکثر ۵ مگابایت</span>
      </div>
    </div>
  );
}
