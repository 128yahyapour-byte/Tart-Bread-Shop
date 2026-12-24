"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function FavoriteButton({
  productId,
  isSignedIn,
  initialFavorite,
  returnTo,
  className = ""
}: {
  productId: string;
  isSignedIn: boolean;
  initialFavorite: boolean;
  returnTo: string;
  className?: string;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initialFavorite);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const positioned = className.includes("absolute");
  const buttonClass = "grid h-10 w-10 place-items-center rounded-control border border-tart-line bg-tart-surface text-tart-accent shadow-soft transition-colors hover:border-tart-accent/40 hover:bg-tart-accent-soft";
  const label = saved ? "حذف از نان‌های محبوب" : "افزودن به نان‌های محبوب";
  const heart = (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" />
    </svg>
  );

  return (
    <div className={positioned ? className : "relative inline-block"}>
      {isSignedIn ? (
        <button
          type="button"
          aria-label={label}
          aria-pressed={saved}
          title={label}
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              const response = await fetch("/api/account/favorites", {
                method: saved ? "DELETE" : "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ productId })
              });
              const result = await response.json().catch(() => null);
              if (!response.ok || !result?.ok) {
                setError(result?.message ?? "ذخیرهٔ نان محبوب انجام نشد؛ دوباره تلاش کنید.");
                return;
              }
              setSaved(Boolean(result.saved));
              if (!result.saved) router.refresh();
            } catch {
              setError("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
            } finally {
              setBusy(false);
            }
          }}
          className={`${buttonClass} disabled:cursor-wait disabled:opacity-60`}
        >
          {heart}
          <span className="sr-only">{label}</span>
        </button>
      ) : (
        <Link
          href={`/login?next=${encodeURIComponent(returnTo)}`}
          aria-label="برای ذخیرهٔ نان محبوب وارد حساب شوید"
          title="برای ذخیره وارد حساب شوید"
          className={buttonClass}
        >
          {heart}
          <span className="sr-only">ورود برای ذخیرهٔ نان محبوب</span>
        </Link>
      )}
      {error && <p role="alert" className="absolute right-0 top-full z-20 mt-2 w-48 rounded-xl bg-white p-2 text-[10px] leading-5 text-tart-red-dark shadow-lg">{error}</p>}
    </div>
  );
}
