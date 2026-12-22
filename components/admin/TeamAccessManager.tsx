"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { faNumber } from "@/lib/money";
import { formatJalali } from "@/lib/jalali";

type AdminRole = "super_admin" | "admin" | "staff" | "accountant";
export type TeamMember = {
  id: string;
  phone: string | null;
  full_name: string;
  role: AdminRole;
  is_active: boolean;
  must_change_password: boolean;
  permissions?: string[] | null;
  preset_id?: string | null;
  created_at: string;
  last_login_at: string | null;
};

export type PresetOption = { id: string; name: string };

type Notice = { type: "ok" | "err"; text: string };
type Credential = { phone: string; password: string };

const roleLabels: Record<AdminRole, string> = {
  super_admin: "مدیر ارشد",
  admin: "مدیر",
  staff: "کارمند",
  accountant: "حسابدار"
};
const roles: AdminRole[] = ["admin", "staff", "accountant", "super_admin"];
const inputClass = "w-full rounded-xl border border-tart-charcoal/12 bg-white px-3.5 py-2.5 text-sm text-tart-charcoal focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tart-red";

export default function TeamAccessManager({
  initialUsers,
  currentAdminId,
  presets,
  loadError
}: {
  initialUsers: TeamMember[];
  currentAdminId: string;
  presets: PresetOption[];
  loadError: string | null;
}) {
  const [users, setUsers] = useState(initialUsers);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, AdminRole>>(
    Object.fromEntries(initialUsers.map((user) => [user.id, user.role]))
  );
  const [presetDrafts, setPresetDrafts] = useState<Record<string, string>>(
    Object.fromEntries(initialUsers.map((user) => [user.id, user.preset_id ?? ""]))
  );
  const [form, setForm] = useState({ full_name: "", phone: "", role: "admin" as AdminRole, preset_id: "" });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [credential, setCredential] = useState<Credential | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const activeCount = users.filter((user) => user.is_active).length;
  const presetNames: Record<string, string> = Object.fromEntries(presets.map((preset) => [preset.id, preset.name]));

  async function createUser(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (form.role === "super_admin" && !(await confirmAction("حساب مدیر ارشد دسترسی کامل به پنل دارد. این حساب را بسازم؟"))) return;

    setBusy("create");
    setNotice(null);
    setCredential(null);
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ساخت حساب کاربری ناموفق بود.");

      const createdUser = result.user as TeamMember;
      setUsers((current) => [createdUser, ...current]);
      setRoleDrafts((current) => ({ ...current, [createdUser.id]: createdUser.role }));
      setPresetDrafts((current) => ({ ...current, [createdUser.id]: createdUser.preset_id ?? "" }));
      setCredential({ phone: createdUser.phone ?? "", password: result.temporaryPassword });
      setForm({ full_name: "", phone: "", role: "admin", preset_id: "" });
      setNotice({ type: "ok", text: result.message });
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ساخت حساب کاربری ناموفق بود." });
    } finally {
      setBusy(null);
    }
  }

  async function updateUser(user: TeamMember, change: { role: AdminRole; preset_id?: string } | { is_active: false }) {
    setBusy(user.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(change)
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ذخیرهٔ تغییر دسترسی ناموفق بود.");

      const updatedUser = result.user as TeamMember;
      setUsers((current) => current.map((item) => item.id === updatedUser.id ? updatedUser : item));
      setRoleDrafts((current) => ({ ...current, [updatedUser.id]: updatedUser.role }));
      setNotice({ type: "ok", text: result.message });
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ذخیرهٔ تغییر دسترسی ناموفق بود." });
    } finally {
      setBusy(null);
    }
  }

  async function saveRole(user: TeamMember) {
    const nextRole = roleDrafts[user.id] ?? user.role;
    if (user.id === currentAdminId || nextRole === user.role) return;
    const nextPreset = presetDrafts[user.id] || null;
    const presetLabel = nextPreset ? ` و پیش‌تنظیم دسترسی «${presetNames[nextPreset]}»` : "";
    const confirmed = await confirmAction(`نقش «${user.full_name}» از «${roleLabels[user.role]}» به «${roleLabels[nextRole]}» تغییر کند${presetLabel}؟ دسترسی جدید بلافاصله اعمال می‌شود.`);
    if (confirmed) void updateUser(user, { role: nextRole, preset_id: nextPreset || undefined });
  }

  /** اعمال یا حذف پیش‌تنظیم دسترسی روی یک حساب بدون تغییر نقش */
  async function applyPreset(user: TeamMember) {
    const nextPreset = presetDrafts[user.id] || null;
    if (user.id === currentAdminId) return;
    const changed = (user.preset_id ?? "") !== (nextPreset ?? "");
    if (!changed) return;
    const confirmed = await confirmAction(nextPreset
      ? `پیش‌تنظیم دسترسی «${presetNames[nextPreset]}» روی حساب «${user.full_name}» اعمال شود؟`
      : `پیش‌تنظیم دسترسی «${user.full_name}» برداشته شود؟ مجوزها به پیش‌فرض نقش برمی‌گردد.`);
    if (!confirmed) return;
    setBusy(user.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ preset_id: nextPreset || null })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "اعمال پیش‌تنظیم ناموفق بود.");
      const updatedUser = result.user as TeamMember;
      setUsers((current) => current.map((item) => item.id === updatedUser.id ? updatedUser : item));
      setNotice({ type: "ok", text: result.message });
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "اعمال پیش‌تنظیم ناموفق بود." });
    } finally {
      setBusy(null);
    }
  }

  /** تغییر رمز در ورود بعدی این حساب اجباری شود */
  async function forcePasswordChange(user: TeamMember) {
    if (user.id === currentAdminId) return;
    const confirmed = await confirmAction(`تغییر رمز در ورود بعدی «${user.full_name}» اجباری شود؟`);
    if (!confirmed) return;
    setBusy(user.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ must_change_password: true })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "اعمال انجام نشد.");
      const updatedUser = result.user as TeamMember;
      setUsers((current) => current.map((item) => item.id === updatedUser.id ? updatedUser : item));
      setNotice({ type: "ok", text: result.message });
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "اعمال انجام نشد." });
    } finally {
      setBusy(null);
    }
  }

  /** خروج اجباری از همهٔ نشست‌های فعال این حساب */
  async function revokeSessions(user: TeamMember) {
    if (user.id === currentAdminId) return;
    const confirmed = await confirmAction(`همهٔ نشست‌های فعال «${user.full_name}» باطل شود؟ باید دوباره وارد شوند.`);
    if (!confirmed) return;
    setBusy(user.id);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/users/${user.id}/sessions`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "باطل‌کردن نشست‌ها ناموفق بود.");
      setNotice({ type: "ok", text: result.message });
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "باطل‌کردن نشست‌ها ناموفق بود." });
    } finally {
      setBusy(null);
    }
  }

  async function deactivateUser(user: TeamMember) {
    if (user.id === currentAdminId || !user.is_active) return;
    const confirmed = await confirmAction(`دسترسی «${user.full_name}» غیرفعال شود؟ نشست‌های فعال این حساب نیز باطل می‌شوند.`);
    if (confirmed) void updateUser(user, { is_active: false });
  }

  async function copyTemporaryPassword() {
    if (!credential) return;
    try {
      await navigator.clipboard.writeText(credential.password);
      setNotice({ type: "ok", text: "رمز موقت کپی شد؛ آن را امن و خارج از این صفحه نگه دارید." });
    } catch {
      setNotice({ type: "err", text: "کپی خودکار در دسترس نیست؛ رمز را دستی از کادر بردارید." });
    }
  }

  return (
    <div className="space-y-5">
      {notice && <p role="status" aria-live="polite" className={`rounded-xl px-4 py-3 text-sm leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>{notice.text}</p>}

      {credential && (
        <section aria-labelledby="temporary-credential-title" className="rounded-2xl border border-tart-gold/40 bg-[#fff8e8] p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 id="temporary-credential-title" className="font-extrabold">رمز موقت؛ فقط همین‌بار نمایش داده می‌شود</h2>
              <p className="mt-1 text-xs leading-6 text-tart-muted">این اطلاعات را امن به صاحب حساب برسانید. تغییر رمز در نخستین ورود اجباری است.</p>
            </div>
            <button type="button" onClick={() => setCredential(null)} className="rounded-full border border-tart-charcoal/15 bg-white px-3 py-2 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red">بستن</button>
          </div>
          <dl className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-white px-3 py-2.5">
              <dt className="text-[11px] font-bold text-tart-muted">شمارهٔ موبایل ورود</dt>
              <dd dir="ltr" className="mt-1 break-all text-left font-latin text-sm">{credential.phone}</dd>
            </div>
            <div className="rounded-xl bg-white px-3 py-2.5">
              <dt className="text-[11px] font-bold text-tart-muted">رمز موقت</dt>
              <dd dir="ltr" className="mt-1 break-all text-left font-mono text-sm">{credential.password}</dd>
            </div>
          </dl>
          <button type="button" onClick={() => void copyTemporaryPassword()} className="mt-3 rounded-full bg-tart-charcoal px-4 py-2 text-xs font-bold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tart-red">کپی رمز موقت</button>
        </section>
      )}

      <section aria-labelledby="create-user-title" className="rounded-2xl bg-tart-charcoal p-4 text-white sm:p-5">
        <div className="mb-4">
          <h2 id="create-user-title" className="text-base font-extrabold">افزودن عضو تیم</h2>
          <p className="mt-1 text-xs leading-6 text-white/65">رمز تصادفی پس از ساخت فقط یک‌بار نشان داده می‌شود و در نخستین ورود باید عوض شود.</p>
        </div>
        <form onSubmit={(event) => void createUser(event)} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1fr_1.15fr_0.8fr_0.8fr_auto] xl:items-end">
          <label className="block text-xs font-bold" htmlFor="team-full-name">نام و نام خانوادگی
            <input id="team-full-name" name="full_name" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} minLength={2} maxLength={255} autoComplete="name" required className={`mt-1.5 ${inputClass}`} />
          </label>
          <label className="block text-xs font-bold" htmlFor="team-phone">شمارهٔ موبایل ورود
            <input id="team-phone" name="phone" type="tel" inputMode="numeric" dir="ltr" placeholder="۰۹۱۲۳۴۵۶۷۸۹" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} maxLength={20} autoComplete="tel" required className={`mt-1.5 text-left ${inputClass}`} />
          </label>
          <label className="block text-xs font-bold" htmlFor="team-role">نقش
            <select id="team-role" name="role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value as AdminRole })} className={`mt-1.5 ${inputClass}`}>
              {roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
            </select>
          </label>
          <label className="block text-xs font-bold" htmlFor="team-preset">پیش‌تنظیم دسترسی (اختیاری)
            <select id="team-preset" name="preset_id" value={form.preset_id} onChange={(event) => setForm({ ...form, preset_id: event.target.value })} className={`mt-1.5 ${inputClass}`}>
              <option value="">پیش‌فرض نقش</option>
              {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
            </select>
          </label>
          <button type="submit" disabled={busy === "create"} className="min-h-11 rounded-full bg-tart-red px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-tart-red-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-wait disabled:opacity-60">
            {busy === "create" ? "در حال ساخت…" : "ساخت حساب"}
          </button>
        </form>
      </section>

      <section aria-labelledby="team-list-title" className="overflow-hidden rounded-2xl border border-tart-charcoal/8 bg-white">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-tart-charcoal/8 px-4 py-4 sm:px-5">
          <div>
            <h2 id="team-list-title" className="font-extrabold">اعضای تیم</h2>
            <p className="mt-1 text-xs text-tart-muted">تغییر نقش و غیرفعال‌سازی پس از تأیید شما انجام می‌شود.</p>
          </div>
          <span className="text-xs text-tart-muted">{faNumber(users.length)} حساب</span>
        </div>

        {loadError && <p role="alert" className="m-4 rounded-xl bg-tart-red/8 p-4 text-sm leading-6 text-tart-red-dark">{loadError}</p>}
        {!loadError && users.length === 0 && <p className="p-8 text-center text-sm leading-7 text-tart-muted">هنوز حسابی برای تیم ساخته نشده است؛ فرم بالا نخستین عضو را اضافه می‌کند.</p>}
        {users.length > 0 && (
          <>
            <div aria-hidden="true" className="hidden grid-cols-[1.45fr_1.4fr_0.9fr_auto] gap-4 bg-tart-cream px-5 py-3 text-[11px] font-bold text-tart-muted lg:grid">
              <span>کاربر</span><span>نقش</span><span>وضعیت و آخرین ورود</span><span>دسترسی</span>
            </div>
            <ul aria-label="حساب‌های تیم" className="divide-y divide-tart-charcoal/8">
              {users.map((user) => {
                const roleDraft = roleDrafts[user.id] ?? user.role;
                const presetDraft = presetDrafts[user.id] ?? "";
                const isCurrentAdmin = user.id === currentAdminId;
                const presetName = user.preset_id ? presetNames[user.preset_id] ?? null : null;
                return (
                  <li key={user.id} className="grid gap-4 px-4 py-4 sm:px-5 lg:grid-cols-[1.35fr_1.35fr_0.95fr_auto] lg:items-center">
                    <div className="min-w-0">
                      <p className="break-words font-bold">{user.full_name}{isCurrentAdmin && <span className="mr-2 rounded-full bg-tart-wheat px-2 py-0.5 text-[10px] font-bold text-tart-brown">حساب جاری</span>}</p>
                      <p dir="ltr" className="mt-1 break-all text-left font-latin text-xs text-tart-muted">{user.phone ?? "بدون شمارهٔ موبایل"}</p>
                      <p className="mt-1 text-[10px] text-tart-muted">ساخته‌شده: {user.created_at ? formatJalali(user.created_at, true) : "—"}</p>
                      <p className="mt-1 text-[10px] leading-5 text-tart-muted">
                        <Link href={`/admin/audit?q=${encodeURIComponent(user.full_name)}`} className="font-bold text-tart-red-dark hover:underline">رویدادهای این حساب در دفتر حسابرسی ←</Link>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                      <label className="min-w-32 flex-1 text-[11px] font-bold text-tart-muted" htmlFor={`team-role-${user.id}`}>نقش
                        <select id={`team-role-${user.id}`} value={roleDraft} disabled={isCurrentAdmin || busy === user.id} onChange={(event) => setRoleDrafts({ ...roleDrafts, [user.id]: event.target.value as AdminRole })} className={`mt-1 block ${inputClass}`}>
                          {roles.map((role) => <option key={role} value={role}>{roleLabels[role]}</option>)}
                        </select>
                      </label>
                      <label className="min-w-32 flex-1 text-[11px] font-bold text-tart-muted" htmlFor={`team-preset-${user.id}`}>پیش‌تنظیم دسترسی
                        <select id={`team-preset-${user.id}`} value={presetDraft} disabled={isCurrentAdmin || busy === user.id} onChange={(event) => setPresetDrafts({ ...presetDrafts, [user.id]: event.target.value })} className={`mt-1 block ${inputClass}`}>
                          <option value="">پیش‌فرض نقش</option>
                          {presets.map((preset) => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
                        </select>
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {!isCurrentAdmin && roleDraft !== user.role && (
                          <button type="button" disabled={busy === user.id} onClick={() => saveRole(user)} className="min-h-10 rounded-full border border-tart-charcoal/15 px-3 text-xs font-bold transition-colors hover:border-tart-red/50 hover:text-tart-red-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red disabled:cursor-not-allowed disabled:opacity-40">اعمال نقش</button>
                        )}
                        {!isCurrentAdmin && (presetDraft || "") !== (user.preset_id ?? "") && (
                          <button type="button" disabled={busy === user.id} onClick={() => applyPreset(user)} className="min-h-10 rounded-full border border-tart-charcoal/15 px-3 text-xs font-bold transition-colors hover:border-tart-red/50 hover:text-tart-red-dark disabled:cursor-not-allowed disabled:opacity-40">اعمال پیش‌تنظیم</button>
                        )}
                      </div>
                      {!isCurrentAdmin && presetName && <p className="w-full text-[10px] font-bold text-tart-green">پیش‌تنظیم فعال: {presetName}</p>}
                    </div>

                    <div className="flex items-center justify-between gap-3 lg:block">
                      <span className={`inline-flex rounded-full px-3 py-1 text-[11px] font-bold ${user.is_active ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/8 text-tart-muted"}`}>
                        {user.is_active ? "فعال" : "غیرفعال"}
                      </span>
                      <p className="mt-1 text-[10px] leading-5 text-tart-muted">آخرین ورود: {user.last_login_at ? formatJalali(user.last_login_at, true) : "هنوز وارد نشده"}</p>
                      {user.must_change_password && user.is_active && <p className="mt-1 text-[10px] font-bold text-tart-brown">تغییر رمز در ورود لازم است</p>}
                    </div>

                    <div className="flex flex-wrap justify-start gap-1.5 lg:justify-end lg:flex-col lg:items-end">
                      {user.is_active && !isCurrentAdmin && !user.must_change_password && (
                        <button type="button" disabled={busy === user.id} onClick={() => forcePasswordChange(user)} className="min-h-10 rounded-full border border-tart-charcoal/15 px-3 text-[11px] font-bold transition-colors hover:border-tart-red/50 hover:text-tart-red-dark disabled:cursor-wait disabled:opacity-50">
                          اجبار تغییر رمز
                        </button>
                      )}
                      {user.is_active && !isCurrentAdmin && (
                        <button type="button" disabled={busy === user.id} onClick={() => revokeSessions(user)} className="min-h-10 rounded-full border border-tart-charcoal/15 px-3 text-[11px] font-bold transition-colors hover:border-tart-red/50 hover:text-tart-red-dark disabled:cursor-wait disabled:opacity-50">
                          باطل‌کردن نشست‌ها
                        </button>
                      )}
                      {user.is_active && !isCurrentAdmin ? (
                        <button type="button" disabled={busy === user.id} onClick={() => deactivateUser(user)} className="min-h-10 rounded-full border border-tart-red/25 px-4 text-xs font-bold text-tart-red-dark transition-colors hover:bg-tart-red/8 focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red disabled:cursor-wait disabled:opacity-50">
                          {busy === user.id ? "در حال ذخیره…" : "غیرفعال‌کردن"}
                        </button>
                      ) : !isCurrentAdmin ? <span className="text-xs text-tart-muted">بدون دسترسی</span> : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
