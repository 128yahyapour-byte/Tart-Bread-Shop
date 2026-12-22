import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSmsDeliveryStatus, getSmsConfig } from "@/lib/auth/sms";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ id: z.string().uuid() });

/** استعلام تحویل یک پیامک ارسال‌شده (رسیدن به گوشی) و ذخیرهٔ نتیجه در sms_log */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const smsConfig = await getSmsConfig();
  if (!(smsConfig.username && smsConfig.password)) {
    return NextResponse.json({ ok: false, message: "پیکربندی فراپیامک کامل نیست؛ استعلام تحویل در دسترس نیست." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "شناسهٔ پیامک نامعتبر است." }, { status: 400 });

  const { data: row } = await supabase
    .from("sms_log")
    .select("id, phone, template, status, provider_ref, delivery_status")
    .eq("id", parsed.data.id)
    .maybeSingle();
  if (!row) return NextResponse.json({ ok: false, message: "ردیف پیامک پیدا نشد." }, { status: 404 });
  if (!row.provider_ref) {
    return NextResponse.json({ ok: false, message: "برای این پیامک شناسهٔ رهگیری ثبت نشده است." }, { status: 409 });
  }

  const delivery = await getSmsDeliveryStatus(String(row.provider_ref), smsConfig);
  await supabase
    .from("sms_log")
    .update({ delivery_code: delivery.code, delivery_status: delivery.status, delivery_checked_at: new Date().toISOString() })
    .eq("id", row.id);

  await logAdminAction(
    guard.admin.id,
    "sms_delivery_check",
    "sms_log",
    row.id,
    { delivery_status: row.delivery_status ?? null },
    { delivery_status: delivery.status, delivery_code: delivery.code, label: delivery.label },
    requestMeta(request)
  );

  return NextResponse.json({ ok: true, delivery });
}
