import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { isTestPaymentAuthority, verifyZarinpalPayment } from "@/lib/payments/zarinpal";
import { getSupabaseAdmin } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** بازگشت به صفحهٔ سفارش در همان میزبان فعلی (پیش‌نمایش یا دامنهٔ اصلی). */
function orderRedirect(request: Request, orderNumber: string, result: "success" | "failed") {
  const path = `/orders/${encodeURIComponent(orderNumber)}?payment=${result}`;
  let base = env.siteUrl;
  try {
    base = new URL(request.url).origin;
  } catch {
    // اگر نشانی درخواست خوانده نشد، به نشانی سایت برمی‌گردیم.
  }
  return NextResponse.redirect(new URL(path, base));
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
  if (!order) return NextResponse.json({ ok: false, message: "سفارش متناظر با این پرداخت پیدا نشد." }, { status: 404 });
  const isTestPayment = isTestPaymentAuthority(authority);
  if (order.payment_status === "paid") return orderRedirect(request, order.order_number, "success");
  if (status !== "OK") {
    await supabase.from("orders").update({ payment_status: "failed" }).eq("id", order.id).eq("payment_status", "pending");
    return orderRedirect(request, order.order_number, "failed");
  }
  if (!isTestPayment && !env.zarinpalMerchantId) return orderRedirect(request, order.order_number, "failed");

  const verification = await verifyZarinpalPayment(authority, Number(order.total));
  if (!verification.ok) {
    await supabase.from("orders").update({ payment_status: "failed" }).eq("id", order.id).eq("payment_status", "pending");
    return orderRedirect(request, order.order_number, "failed");
  }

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
  }
  return orderRedirect(request, order.order_number, "success");
}
