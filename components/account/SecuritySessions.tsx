"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type SessionItem = {
  id: string;
  device: string;
  lastUsedLabel: string;
  current: boolean;
};

export default function SecuritySessions({
  sessions,
  hasPassword
}: {
  sessions: SessionItem[];
  hasPassword: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const hasOther = sessions.some((session) => !session.current);

  async function revokeOne(session: SessionItem) {
    if (busy) return;
    setBusy(session.id);
    setNotice(null);
    try {
      const response = await fetch("/api/account/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke-one", sessionId: session.id })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setNotice({ type: "err", text: result?.message ?? "خروج از این دستگاه انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      if (result.current || session.current) {
        router.push("/");
        router.refresh();
        return;
      }
      setNotice({ type: "ok", text: result.message ?? "نشست این دستگاه بسته شد." });
      router.refresh();
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(null);
    }
  }

  async function revokeOthers() {
    if (busy || !hasOther) return;
    setBusy("others");
    setNotice(null);
    try {
      const response = await fetch("/api/account/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "revoke-others" })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setNotice({ type: "err", text: result?.message ?? "بستن نشست‌های دیگر انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      setNotice({ type: "ok", text: result.message ?? "نشست‌های دستگاه‌های دیگر بسته شدند." });
      router.refresh();
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(null);
    }
  }

  async function savePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy("password");
    setNotice(null);
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword })
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.ok) {
        setNotice({ type: "err", text: result?.message ?? "ساخت رمز عبور انجام نشد؛ دوباره تلاش کنید." });
        return;
      }
      setNewPassword("");
      setNotice({ type: "ok", text: result.message ?? "رمز عبور ذخیره شد." });
      router.refresh();
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      {notice && (
        <p
          role={notice.type === "err" ? "alert" : "status"}
          className={`rounded-2xl p-4 text-sm leading-7 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}
        >
          {notice.text}
        </p>
      )}

      <section className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-tart-red-dark">ورود به حساب</p>
            <h3 className="mt-1 text-lg font-extrabold">دستگاه‌های فعال</h3>
            <p className="mt-1 max-w-xl text-sm leading-7 text-tart-muted">
              دستگاه‌هایی که به حساب شما وارد شده‌اند؛ با «خروج از این دستگاه» فقط همان دستگاه از حساب خارج می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void revokeOthers()}
            disabled={busy !== null || !hasOther}
            title={hasOther ? "همهٔ دستگاه‌های دیگر بسته می‌شوند؛ دستگاه فعلی وارد می‌ماند." : "نشست دیگری برای بستن نیست."}
            className="inline-flex min-h-10 items-center rounded-full border border-tart-red/30 bg-white px-5 py-2.5 text-xs font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy === "others" ? "در حال خارج‌کردن…" : "خروج از همهٔ دستگاه‌ها"}
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-6 text-tart-muted">
          {hasOther
            ? "با «خروج از همهٔ دستگاه‌ها»، دستگاه فعلی وارد می‌ماند و بقیه بی‌درنگ بسته می‌شوند."
            : "فقط همین دستگاه وارد است."}
        </p>

        {sessions.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-tart-charcoal/15 p-6 text-center text-sm text-tart-muted">
            نشست فعالی پیدا نشد.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-tart-charcoal/6">
            {sessions.map((session) => (
              <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-sm font-extrabold">{session.device}</strong>
                    {session.current && (
                      <span className="rounded-full bg-tart-green/10 px-2.5 py-1 text-[10px] font-bold text-tart-green">
                        این دستگاه
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-nums text-[11px] text-tart-muted">
                    آخرین استفاده: {session.lastUsedLabel}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void revokeOne(session)}
                  disabled={busy !== null}
                  className="inline-flex min-h-10 items-center rounded-full border border-tart-charcoal/10 bg-tart-cream px-4 py-2 text-xs font-bold text-tart-charcoal transition hover:border-tart-red/40 hover:text-tart-red-dark disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy === session.id ? "در حال خروج…" : "خروج از این دستگاه"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {!hasPassword && (
        <form
          onSubmit={(event) => void savePassword(event)}
          className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]"
        >
          <p className="text-xs font-bold text-tart-red-dark">ورود با رمز</p>
          <h3 className="mt-1 text-lg font-extrabold">ساخت رمز عبور</h3>
          <p className="mt-1 max-w-xl text-sm leading-7 text-tart-muted">
            هنوز رمز عبوری برای حساب‌تان نساخته‌اید؛ از همین‌جا رمز بسازید تا بعد از این با رمز هم وارد شوید. با ساخت رمز، نشست‌های دستگاه‌های دیگر بسته می‌شوند.
          </p>
          <label className="mt-4 block max-w-md">
            <span className="mb-1.5 block text-xs font-bold">رمز جدید (حداقل ۸ نویسه)</span>
            <input
              type="password"
              dir="ltr"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              minLength={8}
              autoComplete="new-password"
              required
              className="w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-4 py-3 text-left text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={busy !== null}
            className="mt-4 rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white transition hover:bg-tart-red-dark disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy === "password" ? "در حال ذخیره…" : "ساخت رمز عبور"}
          </button>
        </form>
      )}
    </div>
  );
}
