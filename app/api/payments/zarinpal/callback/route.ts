import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { isTestPaymentAuthority, verifyZarinpalPayment } from "@/lib/payments/zarinpal";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { sendOrderEventSms } from "@/lib/notifications";
import { paymentConfirmedSmsMessage, paymentFailedSmsMessage } from "@/lib/order";
import type { DbClient } from "@/lib/db-client";

export const dynamic = "force-dynamic";

function redirectBase(request: Request): string {
  try {
    return new URL(request.url).origin;
  } catch {
    return env.siteUrl;
  }
}

/** بازگشت به صفحهٔ سفارش در همان میزبان فعلی (پیش‌نمایش یا دامنهٔ اصلی). */
function orderRedirect(request: Request, orderNumber: string, result: "success" | "failed") {
  const path = `/orders/${encodeURIComponent(orderNumber)}?payment=${result}`;
  return NextResponse.redirect(new URL(path, redirectBase(request)));
}

/** بازگشت به همان بخش شارژ کیف پول با نتیجهٔ موفق یا ناموفق */
function walletRedirect(request: Request, result: "success" | "failed") {
  const path = `/account/wallet?topup=${result}`;
  return NextResponse.redirect(new URL(path, redirectBase(request)));
}

interface WalletTopupRow {
  id: string;
  customer_id: string;
  amount: number;
  status: string;
  authority: string | null;
}

async function handleWalletTopup(
  request: Request,
  supabase: DbClient,
  topup: WalletTopupRow,
  status: string,
  authority: string
) {
  if (topup.status === "paid") return walletRedirect(request, "success");
  if (topup.status !== "pending") return walletRedirect(request, "failed");

  const fail = async () => {
    await supabase
      .from("customer_wallet_topups")
      .update({ status: "failed" })
      .eq("id", topup.id)
      .eq("status", "pending");
    return walletRedirect(request, "failed");
  };

  if (status !== "OK") return fail();
  if (!isTestPaymentAuthority(authority) && !env.zarinpalMerchantId) return fail();

  const verification = await verifyZarinpalPayment(authority, Number(topup.amount));
  if (!verification.ok) return fail();

  const { data: before } = await supabase
    .from("customers")
    .select("wallet_balance")
    .eq("id", topup.customer_id)
    .maybeSingle();

  const { data: completion, error } = await supabase.rpc("complete_wallet_topup", {
    p_authority: authority,
    p_ref_id: verification.refId
  });
  if (error || !completion?.ok) return walletRedirect(request, "failed");

  if (!completion.reused) {
    await logAdminAction(
      null,
      "wallet_topup",
      "customer",
      topup.customer_id,
      { wallet_balance: Number(before?.wallet_balance ?? 0) },
      {
        amount: Number(topup.amount),
        entry_type: "charge",
        wallet_balance: Number(completion.balance ?? 0),
        ref_id: verification.refId,
        authority
      },
      requestMeta(request)
    );
  }

  return walletRedirect(request, "success");
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const authority = url.searchParams.get("Authority") || "";
  const status = url.searchParams.get("Status") || "";
  if (!authority || authority.length > 100) {
    return NextResponse.json({ ok: false, message: "شناسهٔ بازگشت پرداخت معتبر نیست." }, { status: 400 });
  }
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, total, payment_status, payment_method, payment_authority")
    .eq("payment_authority", authority)
    .in("payment_method", ["online", "wholesale_credit", "card_to_card", "bank_transfer"])
    .maybeSingle();
  if (!order) {
    const { data: topup } = await supabase
      .from("customer_wallet_topups")
      .select("id, customer_id, amount, status, authority")
      .eq("authority", authority)
      .maybeSingle();
    if (topup) return handleWalletTopup(request, supabase, topup as WalletTopupRow, status, authority);
    return NextResponse.json({ ok: false, message: "سفارش متناظر با این پرداخت پیدا نشد." }, { status: 404 });
  }
  const isTestPayment = isTestPaymentAuthority(authority);
  if (order.payment_status === "paid") return orderRedirect(request, order.order_number, "success");

  /* ثبت ناموفق‌شدن پرداخت و پیامک آن به مشتری (فقط وقتی همین درخواست وضعیت را عوض کرده) */
  const markFailed = async () => {
    const { data: failed } = await supabase
      .from("orders")
      .update({ payment_status: "failed" })
      .eq("id", order.id)
      .eq("payment_status", "pending")
      .select("id")
      .maybeSingle();
    if (failed) await sendOrderEventSms(order.id, paymentFailedSmsMessage(order.order_number));
    return orderRedirect(request, order.order_number, "failed");
  };
  if (status !== "OK") return markFailed();
  if (!isTestPayment && !env.zarinpalMerchantId) return markFailed();

  const verification = await verifyZarinpalPayment(authority, Number(order.total));
  if (!verification.ok) return markFailed();

  const { data: updated, error } = await supabase
    .from("orders")
    .update({ payment_status: "paid", payment_ref: verification.refId, payment_gateway: "zarinpal", paid_at: new Date().toISOString() })
    .eq("id", order.id)
    .eq("payment_status", "pending")
    .select("id")
    .maybeSingle();
  if (error) return orderRedirect(request, order.order_number, "failed");
  if (!updated) {
    const { data: current } = await supabase.from("orders").select("payment_status").eq("id", order.id).maybeSingle();
    if (current?.payment_status !== "paid") return orderRedirect(request, order.order_number, "failed");
  } else {
    /* پیامک تأیید پرداخت به مشتری */
    await sendOrderEventSms(order.id, paymentConfirmedSmsMessage(order.order_number));
  }
  return orderRedirect(request, order.order_number, "success");
}
