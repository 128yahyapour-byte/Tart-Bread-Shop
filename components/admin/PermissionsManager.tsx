"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";

import { useMemo, useState } from "react";
import { formatJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_GROUPS,
  ROLE_LABELS,
  defaultPermissionsForRole,
  navPermissionForHref,
  type AdminRole,
  type PermissionGroup
} from "@/lib/auth/permissions";

/** بخش‌های منوی پنل برای پیش‌نمایش «پنل به چشم این نفر» */
const PREVIEW_SECTIONS: { href: string; label: string }[] = [
  { href: "/admin", label: "داشبورد" },
  { href: "/admin/alerts", label: "هشدارهای امروز" },
  { href: "/admin/products", label: "محصولات" },
  { href: "/admin/inventory", label: "موجودی روزانه" },
  { href: "/admin/waste", label: "ضایعات نان" },
  { href: "/admin/flour", label: "دفتر تحویل آرد" },
  { href: "/admin/quality", label: "کنترل کیفیت" },
  { href: "/admin/bakeries", label: "نانوایی‌ها" },
  { href: "/admin/b2b", label: "عمده‌فروشی" },
  { href: "/admin/delivery-capacity", label: "ظرفیت تحویل" },
  { href: "/admin/delivery-blackouts", label: "روزهای بدون تحویل" },
  { href: "/admin/orders", label: "سفارش‌ها" },
  { href: "/admin/sms", label: "پیامک‌های ارسالی" },
  { href: "/admin/sms/inbox", label: "پیامک‌های دریافتی" },
  { href: "/admin/cash-drawer", label: "صندوق روز" },
  { href: "/admin/bake-board", label: "تختهٔ پخت" },
  { href: "/admin/subscriptions", label: "اشتراک هفتگی" },
  { href: "/admin/customers", label: "مشتریان" },
  { href: "/admin/discounts", label: "تخفیف‌ها" },
  { href: "/admin/blog", label: "مجله" },
  { href: "/admin/pages", label: "صفحه‌های ثابت" },
  { href: "/admin/faqs", label: "پرسش‌ها" },
  { href: "/admin/testimonials", label: "بازخورد مشتریان" },
  { href: "/admin/reviews", label: "نظرهای محصولات" },
  { href: "/admin/reports", label: "گزارش‌ها" },
  { href: "/admin/settings", label: "تنظیمات" },
  { href: "/admin/users", label: "حساب‌ها و دسترسی‌ها" },
  { href: "/admin/audit", label: "گزارش رویدادها" }
];

export type PermissionUser = {
  id: string;
  phone: string | null;
  full_name: string;
  role: AdminRole;
  is_active: boolean;
  permissions: string[] | null;
  last_login_at: string | null;
};

type Notice = { type: "ok" | "err"; text: string };
type Mode = "default" | "custom";
type PermissionFilter = "all" | "selected" | "unselected";

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red";

function sameKeys(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const sortedA = [...a].sort();
  const sortedB = [...b].sort();
  return sortedA.every((key, index) => key === sortedB[index]);
}

function keysForUser(user: PermissionUser | undefined): string[] {
  if (!user) return [];
  if (user.role === "super_admin") return [...ALL_PERMISSION_KEYS];
  if (Array.isArray(user.permissions)) {
    if (user.permissions.includes("*")) return [...ALL_PERMISSION_KEYS];
    return user.permissions.filter((key) => ALL_PERMISSION_KEYS.includes(key));
  }
  return defaultPermissionsForRole(user.role);
}

export default function PermissionsManager({
  initialUsers,
  currentAdminId,
  loadError
}: {
  initialUsers: PermissionUser[];
  currentAdminId: string;
  loadError: string | null;
}) {
  const [users, setUsers] = useState(initialUsers);
  const initialSelected =
    initialUsers.find((user) => user.id !== currentAdminId && user.role !== "super_admin")?.id ??
    initialUsers.find((user) => user.id !== currentAdminId)?.id ??
    initialUsers[0]?.id ??
    "";
  const [selectedUserId, setSelectedUserId] = useState(initialSelected);
  const initialUser = initialUsers.find((user) => user.id === initialSelected);
  const [mode, setMode] = useState<Mode>(initialUser?.permissions === null || !initialUser ? "default" : "custom");
  const [selectedKeys, setSelectedKeys] = useState<string[]>(() => keysForUser(initialUser));
  const [userSearch, setUserSearch] = useState("");
  const [permissionSearch, setPermissionSearch] = useState("");
  const [permissionFilter, setPermissionFilter] = useState<PermissionFilter>("all");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [saving, setSaving] = useState(false);

  const selectedUser = users.find((user) => user.id === selectedUserId);
  const isSuperAdminTarget = selectedUser?.role === "super_admin";
  const defaults = useMemo(() => (selectedUser ? defaultPermissionsForRole(selectedUser.role) : []), [selectedUser]);
  const effectiveKeys = selectedUser?.role === "super_admin"
    ? ALL_PERMISSION_KEYS
    : mode === "default"
      ? defaults
      : selectedKeys;
  const effectiveSet = useMemo(() => new Set(effectiveKeys), [effectiveKeys]);

  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    if (!query) return users;
    return users.filter((user) =>
      user.full_name.toLowerCase().includes(query) ||
      (user.phone ?? "").toLowerCase().includes(query) ||
      (ROLE_LABELS[user.role] ?? user.role).toLowerCase().includes(query)
    );
  }, [users, userSearch]);

  const visibleGroups = useMemo(() => {
    const query = permissionSearch.trim().toLowerCase();
    return PERMISSION_GROUPS.map((group) => {
      const permissions = group.permissions.filter((permission) => {
        if (permissionFilter === "selected" && !effectiveSet.has(permission.key)) return false;
        if (permissionFilter === "unselected" && effectiveSet.has(permission.key)) return false;
        if (!query) return true;
        return (
          permission.label.toLowerCase().includes(query) ||
          permission.key.toLowerCase().includes(query) ||
          group.label.toLowerCase().includes(query)
        );
      });
      return { ...group, permissions };
    }).filter((group) => group.permissions.length > 0);
  }, [permissionSearch, permissionFilter, effectiveSet]);

  const dirty = selectedUser
    ? (mode === "default"
        ? selectedUser.permissions !== null
        : selectedUser.permissions === null || !sameKeys(selectedKeys, selectedUser.permissions))
    : false;

  function selectUser(user: PermissionUser) {
    setSelectedUserId(user.id);
    setMode(user.permissions === null ? "default" : "custom");
    setSelectedKeys(keysForUser(user));
    setPermissionSearch("");
    setPermissionFilter("all");
    setNotice(null);
  }

  function switchMode(next: Mode) {
    if (!selectedUser || isSuperAdminTarget) return;
    setMode(next);
    if (next === "default") setSelectedKeys([...defaults]);
    setNotice(null);
  }

  function togglePermission(key: string) {
    if (!selectedUser || isSuperAdminTarget) return;
    setMode("custom");
    setSelectedKeys((current) => {
      const base = mode === "default" ? [...defaults] : current;
      return base.includes(key) ? base.filter((item) => item !== key) : [...base, key];
    });
    setNotice(null);
  }

  function toggleGroup(group: PermissionGroup) {
    if (!selectedUser || isSuperAdminTarget) return;
    const keys = group.permissions.map((permission) => permission.key);
    setMode("custom");
    setSelectedKeys((current) => {
      const base = mode === "default" ? [...defaults] : current;
      const allSelected = keys.every((key) => base.includes(key));
      return allSelected
        ? base.filter((key) => !keys.includes(key))
        : [...new Set([...base, ...keys])];
    });
    setNotice(null);
  }

  function selectAll() {
    if (!selectedUser || isSuperAdminTarget) return;
    setMode("custom");
    setSelectedKeys([...ALL_PERMISSION_KEYS]);
    setNotice(null);
  }

  function clearAll() {
    if (!selectedUser || isSuperAdminTarget) return;
    setMode("custom");
    setSelectedKeys([]);
    setNotice(null);
  }

  function resetToRoleDefaults() {
    if (!selectedUser || isSuperAdminTarget) return;
    setMode("custom");
    setSelectedKeys([...defaults]);
    setNotice(null);
  }

  async function save() {
    if (!selectedUser || saving || isSuperAdminTarget) return;
    const nextPermissions = mode === "default" ? null : selectedKeys;
    const confirmText = nextPermissions === null
      ? `مجوزهای «${selectedUser.full_name}» به پیش‌فرض نقش «${ROLE_LABELS[selectedUser.role]}» برگردد؟`
      : `مجوزهای دقیق «${selectedUser.full_name}» با ${faNumber(selectedKeys.length)} مورد ذخیره شود؟ دسترسی جدید بلافاصله اعمال می‌شود.`;
    if (!(await confirmAction(confirmText))) return;

    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/permissions", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: selectedUser.id, permissions: nextPermissions })
      });
      const result = await response.json();
      if (!response.ok || !result.ok) {
        setNotice({ type: "err", text: result.message ?? "ذخیرهٔ مجوزها ناموفق بود." });
        return;
      }
      const updated = result.user as PermissionUser;
      setUsers((current) => current.map((user) => user.id === updated.id
        ? { ...user, permissions: updated.permissions }
        : user));
      setMode(updated.permissions === null ? "default" : "custom");
      setSelectedKeys(keysForUser({ ...selectedUser, permissions: updated.permissions }));
      setNotice({ type: "ok", text: result.message ?? "مجوزهای دقیق ذخیره شد." });
    } catch {
      setNotice({ type: "err", text: "ارتباط برقرار نشد؛ دوباره تلاش کنید." });
    } finally {
      setSaving(false);
    }
  }

  const customCount = users.filter((user) => user.permissions !== null && user.role !== "super_admin").length;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-tart-red-dark">کنترل دقیق دسترسی‌ها</p>
          <h1 className="mt-1 text-2xl font-extrabold">مجوزهای دسترسی</h1>
          <p className="mt-1 max-w-2xl text-sm leading-7 text-tart-muted">
            برای هر عضو پنل، مجوز هر بخش و هر اقدام را جداگانه روشن یا خاموش کنید؛ یا به پیش‌فرض نقش برگردانید. مدیر ارشد همیشه به همهٔ مجوزها دسترسی دارد.
          </p>
        </div>
        <p className="rounded-full border border-tart-charcoal/10 bg-white px-4 py-2 text-xs font-bold">
          {faNumber(ALL_PERMISSION_KEYS.length)} مجوز · {faNumber(customCount)} عضو با مجوز سفارشی
        </p>
      </header>

      {loadError && <p role="alert" className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">{loadError}</p>}
      {notice && (
        <p role={notice.type === "err" ? "alert" : "status"} aria-live="polite" className={`rounded-xl px-4 py-3 text-sm leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {notice.text}
        </p>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[290px_1fr]">
        <aside className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)] lg:sticky lg:top-20">
          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">جست‌وجوی اعضا</span>
            <input
              value={userSearch}
              onChange={(event) => setUserSearch(event.target.value)}
              placeholder="نام، شمارهٔ موبایل یا نقش…"
              className={inputClass}
            />
          </label>
          <div className="mt-3 max-h-[65vh] space-y-2 overflow-y-auto pr-1">
            {filteredUsers.map((user) => {
              const active = user.id === selectedUserId;
              const custom = user.permissions !== null && user.role !== "super_admin";
              return (
                <button
                  key={user.id}
                  type="button"
                  onClick={() => selectUser(user)}
                  aria-pressed={active}
                  className={`w-full rounded-2xl border p-3 text-right transition ${active ? "border-tart-red bg-tart-red/5" : "border-tart-charcoal/8 bg-white hover:border-tart-red/35"}`}
                >
                  <span className="block truncate text-sm font-bold">
                    {user.full_name}
                    {user.id === currentAdminId && <span className="mr-1.5 rounded-full bg-tart-wheat px-2 py-0.5 text-[9px] font-bold text-tart-brown">شما</span>}
                  </span>
                  <span dir="ltr" className="mt-1 block truncate text-left font-latin text-[10px] text-tart-muted">{user.phone ?? "بدون شمارهٔ موبایل"}</span>
                  <span className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                    <span className="rounded-full bg-tart-charcoal/6 px-2 py-0.5 text-tart-charcoal">{ROLE_LABELS[user.role] ?? user.role}</span>
                    <span className={`rounded-full px-2 py-0.5 ${user.is_active ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/8 text-tart-muted"}`}>
                      {user.is_active ? "فعال" : "غیرفعال"}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 ${custom ? "bg-tart-gold/15 text-tart-brown" : "bg-tart-cream text-tart-muted"}`}>
                      {custom ? `سفارشی (${faNumber(keysForUser(user).length)})` : "پیش‌فرض نقش"}
                    </span>
                  </span>
                </button>
              );
            })}
            {filteredUsers.length === 0 && (
              <p className="rounded-xl border border-dashed border-tart-charcoal/15 px-3 py-6 text-center text-xs leading-6 text-tart-muted">عضوی با این جست‌وجو پیدا نشد.</p>
            )}
          </div>
        </aside>

        <section className="min-w-0 space-y-4">
          {!selectedUser ? (
            <div className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white p-10 text-center text-sm leading-7 text-tart-muted">عضوی از تیم را انتخاب کنید تا مجوزهای او را تنظیم کنید.</div>
          ) : (
            <>
              <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-extrabold">{selectedUser.full_name}</h2>
                    <p dir="ltr" className="mt-1 break-all text-left font-latin text-xs text-tart-muted">{selectedUser.phone ?? "بدون شمارهٔ موبایل"}</p>
                    <p className="mt-1 text-xs text-tart-muted">
                      نقش: {ROLE_LABELS[selectedUser.role] ?? selectedUser.role} · آخرین ورود: {selectedUser.last_login_at ? formatJalali(selectedUser.last_login_at, true) : "هنوز وارد نشده"}
                    </p>
                  </div>
                  <div className="text-left">
                    <p className="font-nums text-2xl font-extrabold text-tart-red-dark">{faNumber(effectiveKeys.length)}</p>
                    <p className="text-[11px] text-tart-muted">از {faNumber(ALL_PERMISSION_KEYS.length)} مجوز فعال</p>
                  </div>
                </div>

                {isSuperAdminTarget ? (
                  <p className="mt-4 rounded-xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-3 text-xs leading-6 text-tart-brown">
                    مدیر ارشد به همهٔ مجوزها دسترسی دارد و مجوزهای او محدود نمی‌شود؛ برای تغییر دسترسی این حساب، از حساب مدیر ارشد دیگری استفاده کنید.
                  </p>
                ) : (
                  <>
                    <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl bg-tart-cream p-2">
                      <button
                        type="button"
                        onClick={() => switchMode("default")}
                        aria-pressed={mode === "default"}
                        className={`rounded-full px-4 py-2 text-xs font-bold transition ${mode === "default" ? "bg-tart-red text-white" : "bg-white text-tart-charcoal hover:bg-tart-red/8"}`}
                      >
                        پیش‌فرض نقش «{ROLE_LABELS[selectedUser.role]}»
                      </button>
                      <button
                        type="button"
                        onClick={() => switchMode("custom")}
                        aria-pressed={mode === "custom"}
                        className={`rounded-full px-4 py-2 text-xs font-bold transition ${mode === "custom" ? "bg-tart-red text-white" : "bg-white text-tart-charcoal hover:bg-tart-red/8"}`}
                      >
                        مجوزهای سفارشی
                      </button>
                      <span className="mr-auto text-[11px] text-tart-muted">
                        {mode === "default" ? "همین حالا مجوزها از نقش پیروی می‌کند" : "فهرست زیر دقیقاً همان دسترسی‌های این عضو است"}
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs font-bold">
                      <button type="button" onClick={selectAll} className="rounded-full border border-tart-charcoal/10 px-4 py-2 transition hover:border-tart-red/40">انتخاب همه</button>
                      <button type="button" onClick={clearAll} className="rounded-full border border-tart-charcoal/10 px-4 py-2 transition hover:border-tart-red/40">پاک کردن همه</button>
                      <button type="button" onClick={resetToRoleDefaults} className="rounded-full border border-tart-charcoal/10 px-4 py-2 transition hover:border-tart-red/40">بازگردانی پیش‌فرض نقش</button>
                      {mode === "custom" && !sameKeys(selectedKeys, defaults) && (
                        <span className="rounded-full bg-tart-gold/15 px-3 py-2 text-tart-brown">با پیش‌فرض نقش تفاوت دارد</span>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
                <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                  <label className="block">
                    <span className="mb-1.5 block text-xs font-bold text-[#4a423a]">جست‌وجوی مجوز</span>
                    <input
                      value={permissionSearch}
                      onChange={(event) => setPermissionSearch(event.target.value)}
                      placeholder="نام بخش یا مجوز…"
                      className={inputClass}
                    />
                  </label>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="فیلتر مجوزها">
                    {([
                      ["all", "همه"],
                      ["selected", "انتخاب‌شده‌ها"],
                      ["unselected", "انتخاب‌نشده‌ها"]
                    ] as [PermissionFilter, string][]).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setPermissionFilter(value)}
                        aria-pressed={permissionFilter === value}
                        className={`rounded-full border px-3 py-2 text-xs font-bold transition ${permissionFilter === value ? "border-tart-red bg-tart-red text-white" : "border-tart-charcoal/10 bg-white hover:border-tart-red/40"}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {visibleGroups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-tart-charcoal/15 bg-white p-8 text-center text-sm leading-7 text-tart-muted">
                  مجوزی با این فیلتر پیدا نشد؛ فیلتر یا جست‌وجو را تغییر دهید.
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {visibleGroups.map((group) => {
                    const groupKeys = group.permissions.map((permission) => permission.key);
                    const selectedInGroup = groupKeys.filter((key) => effectiveSet.has(key)).length;
                    const allSelected = selectedInGroup === groupKeys.length;
                    return (
                      <article key={group.id} className="overflow-hidden rounded-2xl border border-tart-charcoal/6 bg-white shadow-[0_4px_24px_rgba(26,26,26,.04)]">
                        <header className="border-b border-tart-charcoal/8 bg-tart-cream/50 p-3.5">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <h3 className="text-sm font-extrabold">{group.label}</h3>
                              <p className="mt-1 text-[11px] leading-5 text-tart-muted">{group.description}</p>
                            </div>
                            <span className={`shrink-0 rounded-full px-2.5 py-1 font-nums text-[10px] font-bold ${selectedInGroup > 0 ? "bg-tart-green/10 text-tart-green" : "bg-tart-charcoal/8 text-tart-muted"}`}>
                              {faNumber(selectedInGroup)} از {faNumber(groupKeys.length)}
                            </span>
                          </div>
                          {!isSuperAdminTarget && (
                            <button
                              type="button"
                              onClick={() => toggleGroup(group)}
                              className="mt-2 rounded-full border border-tart-charcoal/10 bg-white px-3 py-1.5 text-[11px] font-bold transition hover:border-tart-red/40"
                            >
                              {allSelected ? "برداشتن همهٔ این بخش" : "انتخاب همهٔ این بخش"}
                            </button>
                          )}
                        </header>
                        <ul className="divide-y divide-tart-charcoal/6">
                          {group.permissions.map((permission) => {
                            const checked = effectiveSet.has(permission.key);
                            const differs = !isSuperAdminTarget && checked !== defaults.includes(permission.key);
                            return (
                              <li key={permission.key} className="flex items-start gap-3 px-3.5 py-3">
                                <input
                                  id={`perm-${selectedUser.id}-${permission.key}`}
                                  type="checkbox"
                                  checked={checked}
                                  disabled={isSuperAdminTarget}
                                  onChange={() => togglePermission(permission.key)}
                                  className="mt-1 h-4 w-4 shrink-0 accent-[#d92626]"
                                />
                                <label htmlFor={`perm-${selectedUser.id}-${permission.key}`} className={`min-w-0 flex-1 ${isSuperAdminTarget ? "cursor-default" : "cursor-pointer"}`}>
                                  <span className="block text-sm font-bold leading-6">
                                    {permission.label}
                                    {differs && <span className="mr-1.5 rounded-full bg-tart-gold/15 px-2 py-0.5 text-[9px] font-bold text-tart-brown">برخلاف پیش‌فرض</span>}
                                  </span>
                                  <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-tart-muted">
                                    <code dir="ltr" className="font-latin">{permission.key}</code>
                                    <span>· پیش‌فرض: {ROLE_LABELS[permission.defaultRole]}</span>
                                  </span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      </article>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-tart-charcoal/6 bg-white p-4 shadow-[0_4px_24px_rgba(26,26,26,.05)] lg:sticky lg:bottom-4">
                <p className="text-xs leading-6 text-tart-muted">
                  {isSuperAdminTarget
                    ? "مدیر ارشد به همهٔ مجوزها دسترسی دارد."
                    : dirty
                      ? `تغییر ذخیره‌نشده: ${mode === "default" ? "بازگشت به پیش‌فرض نقش" : `${faNumber(selectedKeys.length)} مجوز سفارشی`}`
                      : "همه‌چیز ذخیره شده است."}
                </p>
                <div className="flex flex-wrap gap-2">
                  {!isSuperAdminTarget && (
                    <>
                      <button
                        type="button"
                        onClick={() => selectUser(selectedUser)}
                        disabled={!dirty || saving}
                        className="rounded-full border border-tart-charcoal/10 px-5 py-2.5 text-xs font-bold transition hover:border-tart-red/40 disabled:opacity-40"
                      >
                        انصراف از تغییر
                      </button>
                      <button
                        type="button"
                        onClick={() => void save()}
                        disabled={!dirty || saving}
                        className="rounded-full bg-tart-red px-6 py-2.5 text-xs font-bold text-white shadow-[0_8px_24px_rgba(217,38,38,.28)] transition hover:bg-tart-red-dark disabled:opacity-40"
                      >
                        {saving ? "در حال ذخیره…" : "ذخیرهٔ مجوزها"}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {mode === "custom" && !isSuperAdminTarget && selectedKeys.length === 0 && (
                <p className="rounded-xl border border-tart-red/20 bg-tart-red/5 p-3 text-xs leading-6 text-tart-red-dark">
                  این عضو هیچ مجوزی ندارد؛ پس از ورود، صفحهٔ «دسترسی ندارید» را می‌بیند تا مجوز تازه‌ای برایش انتخاب شود.
                </p>
              )}
              {mode === "custom" && !isSuperAdminTarget && selectedKeys.length > 0 && !selectedKeys.includes("dashboard.view") && (
                <p className="rounded-xl border border-tart-gold/30 bg-tart-gold/8 p-3 text-xs leading-6 text-tart-brown">
                  مجوز «دیدن داشبورد» انتخاب نشده است؛ این عضو پس از ورود مستقیم صفحهٔ «دسترسی ندارید» را می‌بیند.
                </p>
              )}

              {!isSuperAdminTarget && selectedUser && (
                <section aria-labelledby="panel-preview-title" className="rounded-xl bg-tart-cream p-4">
                  <h3 id="panel-preview-title" className="text-xs font-extrabold">پیش‌نمایش: پنل به چشم «{selectedUser.full_name}»</h3>
                  <p className="mt-1 text-[10px] leading-5 text-tart-muted">بخش‌هایی که با دسترسی فعلی باز می‌شوند؛ این پیش‌نمایش فقط نمایش است و چیزی تغییر نمی‌دهد.</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {PREVIEW_SECTIONS.map((section) => {
                      const permission = navPermissionForHref(section.href);
                      const visible = !permission || effectiveKeys.includes(permission);
                      return (
                        <span key={section.href} className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${visible ? "bg-tart-green/12 text-tart-green" : "bg-tart-charcoal/6 text-tart-muted line-through"}`}>
                          {visible ? "✓ " : ""}{section.label}
                        </span>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
