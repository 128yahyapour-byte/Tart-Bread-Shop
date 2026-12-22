"use client";

import { confirmAction } from "@/components/admin/AdminConfirm";

import { useMemo, useState, type FormEvent } from "react";
import { faNumber } from "@/lib/money";
import {
  ALL_PERMISSION_KEYS,
  PERMISSION_GROUPS,
  type AdminRole,
  type PermissionGroup
} from "@/lib/auth/permissions";

export type PresetRecord = {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
  members: number;
};

export type PresetMember = { id: string; full_name: string; role: AdminRole; preset_id: string | null };

const roleLabels: Record<AdminRole, string> = {
  super_admin: "مدیر ارشد",
  admin: "مدیر",
  staff: "کارمند",
  accountant: "حسابدار"
};

const inputClass = "w-full rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3.5 py-2.5 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-tart-red";

/** تب پیش‌تنظیم‌های دسترسی: نقش‌های سفارشی نام‌دار که روی حساب‌های تیم اعمال می‌شوند */
export default function PermissionPresetsManager({
  initialPresets,
  members,
  currentAdminId
}: {
  initialPresets: PresetRecord[];
  members: PresetMember[];
  currentAdminId: string;
}) {
  const [presets, setPresets] = useState(initialPresets);
  const [editingId, setEditingId] = useState<string | "new" | null>(initialPresets[0]?.id ?? null);
  const [name, setName] = useState(initialPresets[0]?.name ?? "");
  const [description, setDescription] = useState(initialPresets[0]?.description ?? "");
  const [keys, setKeys] = useState<string[]>(initialPresets[0]?.permissions ?? []);
  const [permissionSearch, setPermissionSearch] = useState("");
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const editing = presets.find((preset) => preset.id === editingId) ?? null;
  const membersOf = (presetId: string) => members.filter((member) => member.preset_id === presetId);

  const visibleGroups: PermissionGroup[] = useMemo(() => {
    const query = permissionSearch.trim().toLowerCase();
    if (!query) return PERMISSION_GROUPS;
    return PERMISSION_GROUPS.map((group) => ({
      ...group,
      permissions: group.permissions.filter((permission) =>
        permission.label.toLowerCase().includes(query) || permission.key.toLowerCase().includes(query)
      )
    })).filter((group) => group.permissions.length > 0);
  }, [permissionSearch]);

  function startCreate() {
    setEditingId("new");
    setName("");
    setDescription("");
    setKeys([]);
    setNotice(null);
  }

  function startEdit(preset: PresetRecord) {
    setEditingId(preset.id);
    setName(preset.name);
    setDescription(preset.description ?? "");
    setKeys(preset.permissions);
    setNotice(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (keys.length === 0 && !(await confirmAction("هیچ مجوزی انتخاب نشده؛ حساب‌های این پیش‌تنظیم تقریباً بی‌دسترسی می‌شوند. ادامه می‌دهید؟"))) return;
    setBusy(true);
    setNotice(null);
    try {
      const payload = { name: name.trim(), description: description.trim(), permissions: keys };
      const response = editing
        ? await fetch(`/api/admin/users/presets/${editing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        : await fetch("/api/admin/users/presets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "ذخیرهٔ پیش‌تنظیم ناموفق بود.");
      const saved = result.preset as PresetRecord;
      const members = editing ? membersOf(editing.id).length : 0;
      setPresets((current) => {
        const others = current.filter((preset) => preset.id !== saved.id);
        const stored = current.find((preset) => preset.id === saved.id);
        return [...others, { ...saved, members: stored?.members ?? members }].sort((a, b) => a.name.localeCompare(b.name, "fa"));
      });
      setEditingId(saved.id);
      setNotice({ type: "ok", text: result.message });
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "ذخیرهٔ پیش‌تنظیم ناموفق بود." });
    } finally {
      setBusy(false);
    }
  }

  async function remove(preset: PresetRecord) {
    if (!(await confirmAction(`پیش‌تنظیم «${preset.name}» حذف شود؟ دسترسی ${faNumber(preset.members)} حساب به‌صورت ثابت حفظ می‌شود و دیگر با این پیش‌تنظیم گره نمی‌خورد.`))) return;
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/admin/users/presets/${preset.id}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message ?? "حذف پیش‌تنظیم ناموفق بود.");
      setPresets((current) => current.filter((item) => item.id !== preset.id));
      if (editingId === preset.id) startCreate();
      setNotice({ type: "ok", text: result.message });
    } catch (error) {
      setNotice({ type: "err", text: error instanceof Error ? error.message : "حذف پیش‌تنظیم ناموفق بود." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {notice && (
        <p role="status" aria-live="polite" className={`rounded-xl px-4 py-3 text-sm leading-6 ${notice.type === "ok" ? "bg-tart-green/10 text-tart-green" : "bg-tart-red/8 text-tart-red-dark"}`}>
          {notice.text}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.6fr] lg:items-start">
        <section aria-label="فهرست پیش‌تنظیم‌های دسترسی" className="rounded-2xl border border-tart-charcoal/8 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold">پیش‌تنظیم‌ها</h2>
            <button type="button" onClick={startCreate} className="rounded-full bg-tart-red px-3.5 py-2 text-[11px] font-bold text-white transition hover:bg-tart-red-dark">
              پیش‌تنظیم تازه
            </button>
          </div>
          {presets.length === 0 ? (
            <p className="mt-4 text-xs leading-6 text-tart-muted">هنوز پیش‌تنظیمی ساخته نشده؛ با «پیش‌تنظیم تازه» مجموعه‌ای نام‌دار از مجوزها بسازید (مثل «آشپزخانه» یا «رسید»).</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {presets.map((preset) => {
                const memberNames = membersOf(preset.id).map((member) => member.full_name);
                return (
                  <li key={preset.id} className={`rounded-xl border p-3 transition ${editingId === preset.id ? "border-tart-red/40 bg-tart-cream" : "border-tart-charcoal/8 bg-white"}`}>
                    <div className="flex items-start justify-between gap-2">
                      <button type="button" onClick={() => startEdit(preset)} className="text-right">
                        <strong className="block text-xs">{preset.name}</strong>
                        <p className="mt-0.5 text-[10px] leading-5 text-tart-muted">
                          {faNumber(preset.permissions.length)} مجوز · {faNumber(preset.members)} حساب{memberNames.length > 0 ? `: ${memberNames.join("، ")}` : ""}
                        </p>
                        {preset.description && <p className="mt-1 text-[10px] leading-5 text-tart-muted">{preset.description}</p>}
                      </button>
                      <button type="button" onClick={() => void remove(preset)} disabled={busy} className="shrink-0 rounded-full border border-tart-red/25 px-2.5 py-1 text-[10px] font-bold text-tart-red-dark transition hover:bg-tart-red/8 disabled:opacity-50">
                        حذف
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="preset-editor-title" className="rounded-2xl border border-tart-charcoal/8 bg-white p-4 sm:p-5">
          <h2 id="preset-editor-title" className="text-sm font-extrabold">{editing ? `ویرایش «${editing.name}»` : "پیش‌تنظیم تازه"}</h2>
          <form onSubmit={(event) => void save(event)} className="mt-3 space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-tart-charcoal">نام پیش‌تنظیم
                <input value={name} onChange={(event) => setName(event.target.value)} required minLength={2} maxLength={80} className={`mt-1 ${inputClass}`} />
              </label>
              <label className="block text-xs font-bold text-tart-charcoal">توضیح کوتاه (اختیاری)
                <input value={description} onChange={(event) => setDescription(event.target.value)} maxLength={255} className={`mt-1 ${inputClass}`} />
              </label>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-tart-charcoal">مجوزهای این پیش‌تنظیم ({faNumber(keys.length)} از {faNumber(ALL_PERMISSION_KEYS.length)})</p>
                <input value={permissionSearch} onChange={(event) => setPermissionSearch(event.target.value)} placeholder="جست‌وجوی مجوز…" className="w-44 rounded-xl border border-tart-charcoal/10 bg-tart-cream px-3 py-2 text-xs" aria-label="جست‌وجوی مجوز" />
              </div>
              <div className="mt-2 max-h-96 space-y-3 overflow-y-auto rounded-xl border border-tart-charcoal/8 p-3">
                {visibleGroups.map((group) => (
                  <fieldset key={group.key}>
                    <legend className="text-[11px] font-bold text-tart-muted">{group.label}</legend>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {group.permissions.map((permission) => {
                        const checked = keys.includes(permission.key);
                        return (
                          <label key={permission.key} className={`cursor-pointer rounded-full px-3 py-1.5 text-[10px] font-bold transition ${checked ? "bg-tart-green/12 text-tart-green" : "bg-tart-cream text-tart-muted hover:text-tart-charcoal"}`}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => setKeys((current) => checked ? current.filter((key) => key !== permission.key) : [...current, permission.key])}
                              className="sr-only"
                            />
                            {checked ? "✓ " : ""}{permission.label}
                          </label>
                        );
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
              <p className="mt-2 text-[10px] leading-5 text-tart-muted">
                ذخیرهٔ این پیش‌تنظیم دسترسی همهٔ حساب‌هایی که با آن ساخته شده‌اند را هم‌زمان به‌روز می‌کند و در دفتر حسابرسی ثبت می‌شود.
              </p>
            </div>

            <button type="submit" disabled={busy} className="rounded-full bg-tart-red px-5 py-2.5 text-xs font-bold text-white transition hover:bg-tart-red-dark disabled:opacity-50">
              {busy ? "در حال ذخیره…" : editing ? "ذخیرهٔ پیش‌تنظیم" : "ساخت پیش‌تنظیم"}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
