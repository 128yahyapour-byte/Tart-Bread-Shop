import sharp from "sharp";
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCourierSession } from "@/lib/courier-panel";
import { notifyOrderStatus } from "@/lib/notifications";
import { sendDeliveredReviewReminder } from "@/lib/review-reminder";
import { removeFile, saveFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store" };
const FAILURE_REASONS = ["مشتری در دسترس نبود", "نشانی اشتباه", "از دریافت منصرف شد", "سایر"];

async function encodeProof(input: Buffer): Promise<Buffer | null> {
  try {
    for (let quality = 82; quality >= 28; quality -= 6) {
      const output = await sharp(input)
        .rotate()
        .resize({ width: 1200, withoutEnlargement: true })
        .webp({ quality, effort: 4 })
        .toBuffer();
      if (output.byteLength <= 260 * 1024) return output;
    }
    return await sharp(input).rotate().resize({ width: 900, withoutEnlargement: true }).webp({ quality: 38, effort: 4 }).toBuffer();
  } catch {
    return null;
  }
}

function decodeDataUrl(value: unknown): Buffer | null {
  if (typeof value !== "string") return null;
  const match = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(value.trim());
  if (!match) return null;
  try {
    const bytes = Buffer.from(match[1].replace(/\s+/g, ""), "base64");
    if (!bytes.length || bytes.length > 8 * 1024 * 1024) return null;
    return bytes;
  } catch {
    return null;
  }
}

/** ثبت تحویل با نام گیرنده/عکس یا ثبت تحویل ناموفق توسط پیک همان سفارش */
export async function POST(request: Request, { params }: { params: { id: string } }) {
  const session = await getCourierSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "نشست پیک معتبر نیست؛ دوباره وارد شوید." }, { status: 401, headers: noStore });
  }
  const body = await request.json().catch(() => null);
  const action = String(body?.action ?? "");
  const note = typeof body?.note === "string" ? body.note.trim().slice(0, 400) : "";
  if (action !== "delivered" && action !== "failed") {
    return NextResponse.json({ ok: false, message: "اقدام نامعتبر است." }, { status: 400, headers: noStore });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503, headers: noStore });

  const { data: order } = await supabase
    .from("orders")
    .select(
      "id, order_number, status, delivery_method, delivery_person_id, customer_name, customer_phone, customer_email, payment_method, payment_status, total, courier_picked_at, delivered_at, delivery_proof_path"
    )
    .eq("id", params.id)
    .maybeSingle();
  if (!order || order.delivery_method !== "courier" || String(order.delivery_person_id ?? "") !== session.courier.id) {
    return NextResponse.json({ ok: false, message: "این سفارش به شما سپرده نشده است." }, { status: 404, headers: noStore });
  }
  if (["delivered", "cancelled", "returned"].includes(String(order.status))) {
    return NextResponse.json({ ok: false, message: "وضعیت این سفارش دیگر قابل تغییر نیست." }, { status: 409, headers: noStore });
  }
  if (!["out_for_delivery", "ready"].includes(String(order.status))) {
    return NextResponse.json({ ok: false, message: "ابتدا «شروع ارسال» را بزنید، سپس نتیجهٔ تحویل را ثبت کنید." }, { status: 409, headers: noStore });
  }

  const now = new Date().toISOString();
  const courierName = session.courier.fullName;

  if (action === "failed") {
    const reason = String(body?.reason ?? "").trim();
    if (!FAILURE_REASONS.includes(reason)) {
      return NextResponse.json({ ok: false, message: "دلیل تحویل ناموفق را انتخاب کنید." }, { status: 400, headers: noStore });
    }
    if (reason === "سایر" && note.length < 2) {
      return NextResponse.json({ ok: false, message: "برای گزینهٔ «سایر» توضیح کوتاهی بنویسید." }, { status: 400, headers: noStore });
    }
    const { error } = await supabase
      .from("orders")
      .update({
        status: "ready",
        delivery_failed_reason: reason,
        delivery_failed_at: now,
        delivery_proof_note: note || null,
        courier_note: note ? `${reason} — ${note}` : reason,
        courier_picked_at: null
      })
      .eq("id", order.id);
    if (error) return NextResponse.json({ ok: false, message: "ثبت تحویل ناموفق انجام نشد؛ دوباره تلاش کنید." }, { status: 500, headers: noStore });

    await supabase.from("order_status_history").insert({
      order_id: order.id,
      from_status: order.status,
      to_status: "ready",
      changed_by: null,
      note: `تحویل ناموفق توسط پیک ${courierName}: ${reason}${note ? ` — ${note}` : ""}`
    });
    try {
      await supabase.from("audit_log").insert({
        admin_id: null,
        action: "courier_delivery_failed",
        entity_type: "order",
        entity_id: order.id,
        old_values: { status: order.status },
        new_values: { status: "ready", reason, note: note || null, courier_id: session.courier.id },
        user_agent: `courier:${courierName}`
      });
    } catch {
      /* خطای دفتر حسابرسی مانع ثبت نتیجه نیست. */
    }
    await notifyOrderStatus(order.id, "ready", order.order_number, order.customer_phone, order.customer_email, order.customer_name).catch(() => null);
    return NextResponse.json(
      { ok: true, message: "تحویل ناموفق ثبت شد و سفارش برای پیگیری به وضعیت «آمادهٔ تحویل» برگشت." },
      { headers: noStore }
    );
  }

  const recipientName = typeof body?.recipientName === "string" ? body.recipientName.trim() : "";
  if (recipientName.length < 2) {
    return NextResponse.json({ ok: false, message: "نام گیرندهٔ سفارش را وارد کنید." }, { status: 400, headers: noStore });
  }

  let proofPath: string | null = null;
  const proofBytes = body?.proofDataUrl ? decodeDataUrl(body.proofDataUrl) : null;
  if (body?.proofDataUrl && !proofBytes) {
    return NextResponse.json({ ok: false, message: "عکس تحویل معتبر نیست؛ عکس JPG، PNG یا WebP انتخاب کنید." }, { status: 400, headers: noStore });
  }
  if (proofBytes) {
    const encoded = await encodeProof(proofBytes);
    if (!encoded) return NextResponse.json({ ok: false, message: "پردازش عکس تحویل انجام نشد؛ عکس دیگری انتخاب کنید." }, { status: 400, headers: noStore });
    proofPath = `delivery-proofs/${order.id}-${Date.now()}.webp`;
    try {
      await saveFile("payment-receipts", proofPath, encoded);
    } catch {
      return NextResponse.json({ ok: false, message: "ذخیرهٔ عکس تحویل ناموفق بود؛ بدون عکس دوباره تلاش کنید." }, { status: 503, headers: noStore });
    }
  }

  const collectCash = order.payment_method === "cash_on_delivery" && order.payment_status !== "paid" && body?.cashCollected !== false;
  const update: Record<string, unknown> = {
    status: "delivered",
    delivered_at: order.delivered_at ?? now,
    courier_delivered_at: now,
    courier_picked_at: order.courier_picked_at ?? now,
    delivery_recipient_name: recipientName,
    delivery_proof_note: note || null,
    delivery_failed_reason: null,
    delivery_failed_at: null
  };
  if (proofPath) update.delivery_proof_path = proofPath;
  if (collectCash) {
    update.payment_status = "paid";
    update.paid_at = now;
    update.payment_ref = "نقد دریافت‌شده توسط پیک";
  }

  const { error } = await supabase.from("orders").update(update).eq("id", order.id);
  if (error) {
    if (proofPath) await removeFile("payment-receipts", proofPath);
    return NextResponse.json({ ok: false, message: "ثبت تحویل انجام نشد؛ دوباره تلاش کنید." }, { status: 500, headers: noStore });
  }
  if (proofPath && order.delivery_proof_path && order.delivery_proof_path !== proofPath) {
    await removeFile("payment-receipts", String(order.delivery_proof_path));
  }

  await supabase.from("order_status_history").insert({
    order_id: order.id,
    from_status: order.status,
    to_status: "delivered",
    changed_by: null,
    note: `تحویل به «${recipientName}» توسط پیک ${courierName}${note ? ` — ${note}` : ""}`
  });
  try {
    await supabase.from("audit_log").insert({
      admin_id: null,
      action: "courier_deliver_order",
      entity_type: "order",
      entity_id: order.id,
      old_values: { status: order.status, payment_status: order.payment_status },
      new_values: {
        status: "delivered",
        payment_status: update.payment_status ?? order.payment_status,
        recipient_name: recipientName,
        proof_path: proofPath,
        courier_id: session.courier.id
      },
      user_agent: `courier:${courierName}`
    });
  } catch {
    /* خطای دفتر حسابرسی مانع ثبت تحویل نیست. */
  }

  const notifications = await notifyOrderStatus(order.id, "delivered", order.order_number, order.customer_phone, order.customer_email, order.customer_name);
  try {
    await sendDeliveredReviewReminder(order.id);
  } catch {
    /* یادآوری نظرخواهی اختیاری است. */
  }

  const smsNote = notifications.smsSent ? "" : " پیامک ارسال نشد؛ پیکربندی پیام‌رسان را بررسی کنید.";
  const cashNote = collectCash ? " دریافت نقد هم روی سفارش علامت خورد." : "";
  return NextResponse.json(
    { ok: true, message: `تحویل به «${recipientName}» ثبت شد.${cashNote}${smsNote}` },
    { headers: noStore }
  );
}
