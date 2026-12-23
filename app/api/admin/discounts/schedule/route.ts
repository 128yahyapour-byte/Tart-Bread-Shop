import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";

export const dynamic = "force-dynamic";

const dateString = z.string().datetime({ offset: true, message: "زمان شروع یا پایان معتبر نیست." }).nullable().optional();

const bodySchema = z.object({
  target: z.enum(["campaign", "code"]),
  campaignName: z.string().trim().max(255).optional().or(z.literal("")),
  codeId: z.string().uuid().optional().or(z.literal("")),
  startsAt: dateString,
  expiresAt: dateString
});

/** زمان‌بندی شروع/پایان یک کد یا همهٔ کدهای یک کمپین (وقت تهران) */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }
  const input = parsed.data;
  const campaignName = input.campaignName ?? "";
  if (input.target === "campaign" && !campaignName.trim()) {
    return NextResponse.json({ ok: false, message: "نام کمپین معتبر نیست." }, { status: 400 });
  }
  if (input.target === "code" && !input.codeId) {
    return NextResponse.json({ ok: false, message: "شناسهٔ کد تخفیف معتبر نیست." }, { status: 400 });
  }

  const startsAt = input.startsAt ? new Date(input.startsAt) : null;
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  if ((startsAt && Number.isNaN(startsAt.getTime())) || (expiresAt && Number.isNaN(expiresAt.getTime()))) {
    return NextResponse.json({ ok: false, message: "زمان شروع یا پایان معتبر نیست." }, { status: 400 });
  }
  if (startsAt && expiresAt && startsAt.getTime() >= expiresAt.getTime()) {
    return NextResponse.json({ ok: false, message: "زمان پایان باید بعد از زمان شروع باشد." }, { status: 400 });
  }

  let before: any[] = [];
  if (input.target === "campaign") {
    const { data, error } = await supabase
      .from("discount_codes")
      .select("id, code, campaign_name, starts_at, expires_at, is_active")
      .eq("campaign_name", campaignName.trim());
    if (error) return NextResponse.json({ ok: false, message: "خواندن کدهای کمپین انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
    before = data ?? [];
    if (!before.length) return NextResponse.json({ ok: false, message: "کمپینی با این نام پیدا نشد." }, { status: 404 });
  } else {
    const { data, error } = await supabase
      .from("discount_codes")
      .select("id, code, campaign_name, starts_at, expires_at, is_active")
      .eq("id", input.codeId)
      .maybeSingle();
    if (error) return NextResponse.json({ ok: false, message: "خواندن کد تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
    if (!data) return NextResponse.json({ ok: false, message: "کد تخفیف پیدا نشد." }, { status: 404 });
    before = [data];
  }

  const values = {
    starts_at: startsAt ? startsAt.toISOString() : null,
    expires_at: expiresAt ? expiresAt.toISOString() : null
  };
  let update = supabase.from("discount_codes").update(values);
  update = input.target === "campaign"
    ? update.eq("campaign_name", campaignName.trim())
    : update.eq("id", input.codeId);
  const { data: updated, error } = await update.select("id");
  if (error) {
    return NextResponse.json({ ok: false, message: "ذخیرهٔ زمان‌بندی کدهای تخفیف انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!(updated ?? []).length) {
    return NextResponse.json({ ok: false, message: "کد یا کمپین برای زمان‌بندی پیدا نشد." }, { status: 404 });
  }

  await logAdminAction(
    guard.admin.id,
    input.target === "campaign" ? "schedule_discount_campaign" : "schedule_discount_code",
    "discount_campaign",
    input.target === "code" ? (input.codeId ?? null) : null,
    before.map((row) => ({
      id: row.id,
      code: row.code,
      campaign_name: row.campaign_name,
      starts_at: row.starts_at,
      expires_at: row.expires_at,
      is_active: row.is_active
    })),
    { ...values, target: input.target, campaign_name: campaignName.trim() || null },
    requestMeta(request)
  );

  const label = input.target === "campaign" ? `کمپین «${campaignName.trim()}»` : `کد «${before[0]?.code ?? ""}»`;
  return NextResponse.json(
    { ok: true, message: `زمان‌بندی ${label} ذخیره شد.` },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
