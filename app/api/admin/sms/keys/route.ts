import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import {
  getSmsConfig,
  getSmsCredit,
  getSmsPanelSettings,
  SMS_SETTINGS_KEY
} from "@/lib/auth/sms";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  username: z.string().trim().min(1, "نام کاربری پنل لازم است.").max(64),
  password: z.string().max(128).optional(),
  sender: z.string().trim().min(1, "شمارهٔ خط فرستنده لازم است.").max(32),
  costPerSms: z.number().positive("هزینهٔ هر پیامک باید عددی بزرگ‌تر از صفر باشد.").max(1_000_000).optional()
});

/**
 * ذخیرهٔ کلیدهای فراپیامک در تنظیمات پنل (فقط مدیر و بالاتر). رمز خالی یعنی
 * رمز قبلی بماند. متغیرهای محیطی FARAPAYAMAK_* همیشه اولویت دارند.
 */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: parsed.error.issues[0]?.message ?? "اطلاعات کلیدها نامعتبر است." }, { status: 400 });
  }
  const { username, password, sender, costPerSms } = parsed.data;

  const { data: before } = await supabase.from("settings").select("key, value").eq("key", SMS_SETTINGS_KEY).maybeSingle();
  const previous = (before?.value ?? {}) as { username?: string; password?: string; sender?: string; costPerSms?: number };
  const next = {
    username,
    password: password ? password : String(previous.password ?? ""),
    sender,
    costPerSms: costPerSms ?? (Number(previous.costPerSms) > 0 ? Number(previous.costPerSms) : undefined)
  };
  if (!next.password) {
    return NextResponse.json({ ok: false, message: "رمز پنل فراپیامک برای بار نخست لازم است." }, { status: 400 });
  }

  const { error } = await supabase
    .from("settings")
    .upsert({ key: SMS_SETTINGS_KEY, value: next, group_name: "sms", updated_by: guard.admin.id, updated_at: new Date().toISOString() });
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ کلیدهای پیامک ناموفق بود." }, { status: 500 });

  await logAdminAction(
    guard.admin.id,
    "sms_keys_update",
    "setting",
    SMS_SETTINGS_KEY,
    { username: previous.username ?? null, sender: previous.sender ?? null },
    { username, sender, costPerSms: next.costPerSms ?? null, passwordChanged: Boolean(password) },
    requestMeta(request)
  );

  /* بلافاصله بعد از ذخیره، اتصال را امتحان کن تا نتیجهٔ سبز یا قرمز همان‌جا معلوم شود */
  const config = await getSmsConfig();
  const credit = await getSmsCredit(config);
  const masked = credit.ok
    ? { ok: true, message: `کلیدها ذخیره شد و اتصال برقرار است؛ اعتبار: ${credit.credit}`, credit: credit.credit }
    : { ok: false, message: `کلیدها ذخیره شد اما اتصال برقرار نشد: ${credit.message}`, credit: null };

  return NextResponse.json({ ok: true, message: masked.message, connectionOk: credit.ok, credit: masked.credit });
}
