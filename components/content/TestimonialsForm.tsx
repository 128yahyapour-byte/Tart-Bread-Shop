"use client";

import { useState, type FormEvent } from "react";

export default function TestimonialsForm() {
  const [name, setName] = useState("");
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/testimonials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, rating, content })
      });
      const result = await response.json();
      setMessage(result.message ?? (result.ok ? "بازخورد شما ثبت شد." : "ثبت بازخورد انجام نشد."));
      if (result.ok) {
        setName("");
        setContent("");
        setRating(5);
      }
    } catch {
      setMessage("ارتباط برقرار نشد؛ دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-3 rounded-3xl border border-tart-charcoal/8 bg-white p-5">
      <h2 className="text-lg font-extrabold">تجربه‌تان را بنویسید</h2>
      <p className="text-xs leading-6 text-tart-muted">بازخورد پیش از نمایش، توسط مجتمع بررسی می‌شود.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs font-bold">
          نام نمایشی
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required className="mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm font-normal" />
        </label>
        <label className="block text-xs font-bold">
          امتیاز
          <select value={rating} onChange={(event) => setRating(Number(event.target.value))} className="mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm font-normal">
            {[5, 4, 3, 2, 1].map((value) => <option key={value} value={value}>{value.toLocaleString("fa-IR")} از ۵</option>)}
          </select>
        </label>
      </div>
      <label className="block text-xs font-bold">
        متن بازخورد
        <textarea value={content} onChange={(event) => setContent(event.target.value)} maxLength={1000} rows={4} required className="mt-1.5 w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm font-normal" />
      </label>
      {message && <p role="status" className="rounded-xl bg-tart-green/10 p-3 text-sm text-tart-green">{message}</p>}
      <button type="submit" disabled={busy} className="rounded-full bg-tart-red px-6 py-3 text-sm font-bold text-white disabled:opacity-60">{busy ? "در حال ثبت…" : "ارسال برای بررسی"}</button>
    </form>
  );
}
