import { NextResponse } from "next/server";
import { z } from "zod";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { env, isOnlinePaymentAvailable } from "@/lib/env";
import { paymentUrlForAuthority, requestZarinpalAuthority } from "@/lib/payments/zarinpal";
import { WALLET_TOPUP_MAX, WALLET_TOPUP_MIN } from "@/lib/wallet-topup";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  amount: z.number().int().min(WALLET_TOPUP_MIN).max(WALLET_TOPUP_MAX)
});

const noStore = { "Cache-Control": "private, no-store" };

/** آغاز شارژ کیف پول با پرداخت آنلاین زرین‌پال برای مشتری واردشده */
export async function POST(request: Request) {
  const limit = checkRateLimit(request, "wallet-topup", 10, 10 * 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "تعداد درخواست شارژ کیف پول زیاد است؛ کمی بعد دوباره تلاش کنید." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds), ...noStore } }
    );
  }

  const session = await getCustomerSession();
  if (!session) return NextResponse.json({ ok: false, message: "برای شارژ کیف پول ابتدا وارد حساب خود شوید." }, { status: 401, headers: noStore });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });
  if (!isOnlinePaymentAvailable()) {
    return NextResponse.json(
      { ok: false, message: "درگاه پرداخت آنلاین پیکربندی نشده است؛ فعلاً شارژ کیف پول با پرداخت آنلاین در دسترس نیست." },
      { status: 503, headers: noStore }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    const tooSmall = Number(body?.amount) < WALLET_TOPUP_MIN;
    return NextResponse.json(
      {
        ok: false,
        message: tooSmall
          ? "حداقل مبلغ شارژ کیف پول ۵۰٬۰۰۰ تومان است."
          : "مبلغ شارژ کیف پول باید عدد صحیح و حداکثر ۵٬۰۰۰٬۰۰۰ تومان باشد."
      },
      { status: 400, headers: noStore }
    );
  }
  const amount = parsed.data.amount;

  const { data: topup, error: insertError } = await supabase
    .from("customer_wallet_topups")
    .insert({ customer_id: session.customer.id, amount, status: "pending" })
    .select("id")
    .maybeSingle();
  if (insertError || !topup) {
    return NextResponse.json(
      { ok: false, message: "ثبت درخواست شارژ کیف پول انجام نشد؛ کمی بعد دوباره تلاش کنید." },
      { status: 503, headers: noStore }
    );
  }

  const callbackUrl = `${env.siteUrl.replace(/\/$/, "")}/api/payments/zarinpal/callback`;
  const gateway = await requestZarinpalAuthority({
    amount,
    callbackUrl,
    description: `شارژ کیف پول مجتمع نان تارت — ${amount.toLocaleString("fa-IR")} تومان`,
    mobile: session.customer.phone,
    email: session.customer.email,
    metadata: { wallet_topup_id: topup.id }
  });
  if (!gateway.ok) {
    await supabase.from("customer_wallet_topups").update({ status: "failed" }).eq("id", topup.id).eq("status", "pending");
    return NextResponse.json({ ok: false, message: gateway.message }, { status: 503, headers: noStore });
  }

  const { data: updated, error: updateError } = await supabase
    .from("customer_wallet_topups")
    .update({ authority: gateway.authority })
    .eq("id", topup.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (updateError || !updated) {
    await supabase.from("customer_wallet_topups").update({ status: "failed" }).eq("id", topup.id).eq("status", "pending");
    return NextResponse.json(
      { ok: false, message: "پیوند پرداخت ساخته شد اما ثبت آن کامل نشد؛ دوباره تلاش کنید." },
      { status: 503, headers: noStore }
    );
  }

  return NextResponse.json(
    { ok: true, paymentUrl: paymentUrlForAuthority(gateway.authority) },
    { headers: noStore }
  );
}
