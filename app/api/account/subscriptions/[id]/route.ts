import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { tehranToday } from "@/lib/admin/tehran";
import { formatJalali } from "@/lib/jalali";
import { shiftDate, nextMonthlySubscriptionDate, subscriptionWeekdayOfDate } from "@/lib/subscriptions";
import { subscriptionCadenceLabel, subscriptionCadencePeriodLabel } from "@/lib/subscription-cadence";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ action: z.enum(["pause", "resume", "skip", "unskip", "cancel"]) });

const noStore = { "Cache-Control": "private, no-store" };

/**
 * مدیریت اشتراک هفتگی: توقف، ادامه، رد کردن یک هفته، لغو رد کردن و لغو اشتراک.
 * همهٔ تغییرها فقط روی اشتراک خود مشتری اعمال می‌شود.
 */
export async function PATCH(request: Request, { params }: { params: { id: string } }) {
  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "برای مدیریت اشتراک ابتدا وارد حساب خود شوید." }, { status: 401 });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) return NextResponse.json({ ok: false, message: "درخواست معتبر نیست." }, { status: 400 });

  const { data: subscription, error } = await supabase
    .from("bread_subscriptions")
    .select("id, customer_id, status, cadence, weekday, day_of_month, skip_next_date")
    .eq("id", params.id)
    .maybeSingle();
  if (error) return NextResponse.json({ ok: false, message: "خواندن اشتراک انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
  if (!subscription || subscription.customer_id !== session.customer.id) {
    return NextResponse.json({ ok: false, message: "اشتراک پیدا نشد." }, { status: 404 });
  }

  const action = parsed.data.action;
  const today = tehranToday();
  const monthly = subscription.cadence === "monthly";
  const cadenceLabel = subscriptionCadenceLabel(subscription.cadence);
  const period = subscriptionCadencePeriodLabel(subscription.cadence);
  const nextPeriod = monthly ? "ماه بعد" : "هفتهٔ بعد";
  const periodWithY = monthly ? "ماهی" : "هفته‌ای";

  if (action === "pause") {
    if (subscription.status !== "active") {
      return NextResponse.json({ ok: false, message: "این اشتراک فعال نیست؛ فقط اشتراک فعال موقتاً متوقف می‌شود." }, { status: 409 });
    }
    const { error: updateError } = await supabase.from("bread_subscriptions").update({ status: "paused" }).eq("id", subscription.id);
    if (updateError) return NextResponse.json({ ok: false, message: "توقف اشتراک انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
    return NextResponse.json({ ok: true, message: "اشتراک موقتاً متوقف شد؛ تا دوباره فعالش کنید پیش‌نویس سفارش تازه ساخته نمی‌شود." }, { headers: noStore });
  }

  if (action === "resume") {
    if (subscription.status !== "paused") {
      return NextResponse.json({ ok: false, message: "این اشتراک متوقف نیست تا ادامه داده شود." }, { status: 409 });
    }
    const { error: updateError } = await supabase.from("bread_subscriptions").update({ status: "active" }).eq("id", subscription.id);
    if (updateError) return NextResponse.json({ ok: false, message: "ادامهٔ اشتراک انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
    return NextResponse.json({ ok: true, message: `اشتراک دوباره فعال شد؛ در روز انتخابی ${monthly ? "هر ماه" : "هر هفته"}، پیش‌نویس سفارش بعدی ساخته می‌شود.` }, { headers: noStore });
  }

  if (action === "cancel") {
    if (subscription.status === "cancelled") {
      return NextResponse.json({ ok: false, message: "این اشتراک قبلاً لغو شده است." }, { status: 409 });
    }
    const now = new Date().toISOString();
    const { error: updateError } = await supabase
      .from("bread_subscriptions")
      .update({ status: "cancelled", cancelled_at: now, skip_next_date: null })
      .eq("id", subscription.id);
    if (updateError) return NextResponse.json({ ok: false, message: "لغو اشتراک انجام نشد؛ دوباره تلاش کنید." }, { status: 503 });
    await supabase
      .from("bread_subscription_drafts")
      .update({ status: "cancelled" })
      .eq("subscription_id", subscription.id)
      .eq("status", "pending");
    return NextResponse.json({ ok: true, message: `اشتراک ${cadenceLabel} نان لغو شد؛ پیش‌نویس تأییدنشده هم لغو شد.` }, { headers: noStore });
  }

  if (subscription.status === "cancelled") {
    return NextResponse.json({ ok: false, message: "این اشتراک لغو شده است." }, { status: 409 });
  }

  if (action === "unskip") {
    if (!subscription.skip_next_date) {
      return NextResponse.json({ ok: false, message: `هیچ ${periodWithY} برای رد کردن ثبت نشده است.` }, { status: 409 });
    }
    const { error: updateError } = await supabase.from("bread_subscriptions").update({ skip_next_date: null }).eq("id", subscription.id);
    if (updateError) return NextResponse.json({ ok: false, message: `لغو رد کردن ${period} انجام نشد؛ دوباره تلاش کنید.` }, { status: 503 });
    return NextResponse.json({ ok: true, message: `رد کردن ${period} لغو شد؛ سفارش آن ${period} دوباره ساخته می‌شود.` }, { headers: noStore });
  }

  // action === "skip": نزدیک‌ترین تحویل پیش‌رو رد می‌شود
  const { data: pendingToday, error: pendingError } = await supabase
    .from("bread_subscription_drafts")
    .select("id, delivery_date")
    .eq("subscription_id", subscription.id)
    .eq("delivery_date", today)
    .eq("status", "pending")
    .maybeSingle();
  if (pendingError) return NextResponse.json({ ok: false, message: `بررسی پیش‌نویس این ${period} انجام نشد؛ دوباره تلاش کنید.` }, { status: 503 });

  if (pendingToday) {
    const { error: skipError } = await supabase
      .from("bread_subscription_drafts")
      .update({ status: "skipped" })
      .eq("id", pendingToday.id)
      .eq("status", "pending");
    if (skipError) return NextResponse.json({ ok: false, message: `رد کردن این ${period} انجام نشد؛ دوباره تلاش کنید.` }, { status: 503 });
    return NextResponse.json(
      {
        ok: true,
        message: `سفارش ${formatJalali(`${today}T12:00:00+03:30`, true)} رد شد؛ ${nextPeriod} طبق معمول پیش‌نویس ساخته می‌شود.`
      },
      { headers: noStore }
    );
  }

  // نزدیک‌ترین تحویل پیش‌رو: هفتگی روز همان هفته، ماهانه روز همان ماه از فردا به بعد.
  let target = today;
  if (monthly) {
    target = nextMonthlySubscriptionDate(Number(subscription.day_of_month ?? 1), shiftDate(today, 1));
  } else {
    for (let attempt = 0; attempt < 8; attempt += 1) {
      target = shiftDate(target, 1);
      if (subscriptionWeekdayOfDate(target) === subscription.weekday) break;
    }
  }
  const maxAttempts = monthly ? 24 : 8;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { data: existing, error: existingError } = await supabase
      .from("bread_subscription_drafts")
      .select("id")
      .eq("subscription_id", subscription.id)
      .eq("delivery_date", target)
      .maybeSingle();
    if (existingError) return NextResponse.json({ ok: false, message: `بررسی ${nextPeriod} انجام نشد؛ دوباره تلاش کنید.` }, { status: 503 });
    if (!existing) break;
    target = monthly
      ? nextMonthlySubscriptionDate(Number(subscription.day_of_month ?? 1), shiftDate(target, 1))
      : shiftDate(target, 7);
  }

  const { error: updateError } = await supabase.from("bread_subscriptions").update({ skip_next_date: target }).eq("id", subscription.id);
  if (updateError) return NextResponse.json({ ok: false, message: `رد کردن یک ${period} انجام نشد؛ دوباره تلاش کنید.` }, { status: 503 });
  return NextResponse.json(
    { ok: true, skipNextDate: target, message: `این ${period} رد شد؛ سفارش ${formatJalali(`${target}T12:00:00+03:30`, true)} ساخته نمی‌شود.` },
    { headers: noStore }
  );
}
