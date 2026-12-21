import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSmsConfig, getSmsCredit, getSmsPanelSettings, SMS_CREDIT_THRESHOLD } from "@/lib/auth/sms";

export const dynamic = "force-dynamic";

/**
 * وضعیت اتصال و اعتبار زیرساخت پیامک: کلیدها (محیطی یا پنل)، نتیجهٔ اتصال،
 * ماندهٔ اعتبار و تعداد پیامک تقریبی برای هشدار «کمتر از ۱۰۰۰ پیامک».
 */
export async function GET() {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const config = await getSmsConfig();
  const panel = await getSmsPanelSettings();
  const keys = {
    username: { set: Boolean(config.username), source: envSource(config.username, "username") },
    password: { set: Boolean(config.password), source: envSource(config.password, "password") },
    sender: { set: Boolean(config.sender), source: envSource(config.sender, "sender") }
  };
  const configured = Boolean(config.username && config.password && config.sender);
  const credit = configured ? await getSmsCredit(config) : null;
  const estimated = credit?.ok && credit.credit !== null && panel.costPerSms > 0
    ? Math.floor(credit.credit / panel.costPerSms)
    : null;

  return NextResponse.json({
    ok: true,
    source: config.source,
    keys,
    configured,
    envConfigured: Boolean(env.farapayamakUsername && env.farapayamakPassword && env.farapayamakSender),
    connection: credit
      ? { ok: credit.ok, message: credit.message, retStatus: credit.retStatus }
      : { ok: false, message: "پیکربندی فراپیامک کامل نیست؛ نام کاربری، رمز و خط فرستنده را تنظیم کنید.", retStatus: null },
    credit: credit?.ok ? credit.credit : null,
    costPerSms: panel.costPerSms,
    estimatedMessages: estimated,
    threshold: SMS_CREDIT_THRESHOLD,
    low: estimated !== null && estimated < SMS_CREDIT_THRESHOLD
  });
}

/** منبع هر کلید: متغیر محیطی اولویت دارد، بعد کلید ذخیره‌شده در پنل */
function envSource(value: string, field: "username" | "password" | "sender"): "env" | "panel" | "none" {
  if (!value) return "none";
  const fromEnv =
    (field === "username" && env.farapayamakUsername) ||
    (field === "password" && env.farapayamakPassword) ||
    (field === "sender" && env.farapayamakSender);
  return fromEnv ? "env" : "panel";
}
