import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { canAccessOrder } from "@/lib/order-access";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { hasValidFileSignature } from "@/lib/file-validation";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { saveFile, removeFile } from "@/lib/storage";
import { receiptReceivedSmsMessage } from "@/lib/order";
import { sendOrderEventSms } from "@/lib/notifications";

export const dynamic = "force-dynamic";

const allowedTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf"
};
const MAX_SIZE = 5 * 1024 * 1024;

export async function POST(request: Request, { params }: { params: { orderNumber: string } }) {
  const limit = checkRateLimit(request, "receipt-upload", 10, 60 * 60_000);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد بارگذاری رسیدها زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });
  const orderNumber = decodeURIComponent(params.orderNumber);
  const { data: order } = await supabase
    .from("orders")
    .select("id, order_number, customer_id, tracking_token_hash, payment_method, payment_status, receipt_path, receipt_status")
    .eq("order_number", orderNumber)
    .maybeSingle();
  if (!order) return NextResponse.json({ ok: false, message: "سفارش پیدا نشد." }, { status: 404 });
  if (!(await canAccessOrder(order))) return NextResponse.json({ ok: false, message: "برای بارگذاری رسید، ابتدا سفارش را با موبایل ثبت‌شده پیگیری کنید." }, { status: 403 });
  if (!["card_to_card", "bank_transfer"].includes(order.payment_method) || order.payment_status !== "pending") {
    return NextResponse.json({ ok: false, message: "رسید فقط برای سفارش کارت‌به‌کارت یا حوالهٔ پرداخت‌نشده پذیرفته می‌شود." }, { status: 409 });
  }
  if (order.receipt_status === "pending") {
    return NextResponse.json({ ok: false, message: "رسید قبلی هنوز در انتظار بررسی مدیر است؛ تا اعلام نتیجه، رسید دیگری بارگذاری نکنید." }, { status: 409 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ ok: false, message: "تصویر یا PDF رسید را انتخاب کنید." }, { status: 400 });
  const extension = allowedTypes[file.type];
  if (!extension) return NextResponse.json({ ok: false, message: "فقط رسید JPG، PNG، WebP یا PDF مجاز است." }, { status: 400 });
  if (file.size > MAX_SIZE) return NextResponse.json({ ok: false, message: "حجم رسید باید کمتر از ۵ مگابایت باشد." }, { status: 400 });
  if (!(await hasValidFileSignature(file))) return NextResponse.json({ ok: false, message: "محتوای فایل با نوع رسید اعلام‌شده سازگار نیست." }, { status: 400 });

  const path = `${order.id}/${randomUUID()}.${extension}`;
  try {
    await saveFile("payment-receipts", path, Buffer.from(await file.arrayBuffer()));
  } catch {
    return NextResponse.json({ ok: false, message: "بارگذاری رسید انجام نشد؛ دسترسی نوشتن دیسک را بررسی کنید." }, { status: 503 });
  }

  let receiptUpdate = supabase
    .from("orders")
    .update({ receipt_path: path, receipt_status: "pending", receipt_review_note: null, receipt_reviewed_at: null, receipt_reviewed_by: null })
    .eq("id", order.id)
    .eq("payment_status", "pending");
  receiptUpdate = order.receipt_path
    ? receiptUpdate.eq("receipt_path", order.receipt_path)
    : receiptUpdate.is("receipt_path", null);
  receiptUpdate = order.receipt_status === null
    ? receiptUpdate.is("receipt_status", null)
    : receiptUpdate.eq("receipt_status", order.receipt_status);
  const { error: updateError, data: updated } = await receiptUpdate.select("id").maybeSingle();
  if (updateError || !updated) {
    await removeFile("payment-receipts", path);
    return NextResponse.json({ ok: false, message: "ثبت رسید انجام نشد؛ وضعیت سفارش یا رسید هم‌زمان تغییر کرده است." }, { status: updateError ? 503 : 409 });
  }
  if (order.receipt_path) await removeFile("payment-receipts", order.receipt_path);
  /* پیامک دریافت رسید به مشتری؛ خطای پیامک مانع پاسخ موفق نمی‌شود */
  await sendOrderEventSms(order.id, receiptReceivedSmsMessage(order.order_number));
  return NextResponse.json({ ok: true, message: "رسید بارگذاری شد و پس از بررسی مدیر اعلام نتیجه می‌شود." });
}
