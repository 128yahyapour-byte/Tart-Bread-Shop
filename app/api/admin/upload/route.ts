import sharp from "sharp";
import { NextResponse } from "next/server";
import { publicUrl, removeFile, saveFile } from "@/lib/storage";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { hasValidFileSignature } from "@/lib/file-validation";

export const dynamic = "force-dynamic";

const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_SIZE = 5 * 1024 * 1024; // ۵ مگابایت
const MAX_WEBP_BYTES = 200 * 1024; // ۲۰۰ کیلوبایت

/** تبدیل تصویر به WebP با عرض مشخص؛ کیفیت پله‌ای کم می‌شود تا حجم زیر سقف برسد. */
async function encodeWebp(input: Buffer, width: number): Promise<{ data: Buffer; width: number; height: number } | null> {
  try {
    let last: { data: Buffer; width: number; height: number } | null = null;
    for (let quality = 82; quality >= 20; quality -= 4) {
      const output = await sharp(input)
        .rotate()
        .resize({ width, withoutEnlargement: true })
        .webp({ quality, effort: 4 })
        .toBuffer({ resolveWithObject: true });
      last = { data: output.data, width: output.info.width, height: output.info.height };
      if (output.data.byteLength <= MAX_WEBP_BYTES) return last;
    }
    return last;
  } catch {
    return null;
  }
}

/** بارگذاری تصویر محصول روی دیسک سرور: WebP ۸۰۰ پیکسل (زیر ۲۰۰ کیلوبایت) و نسخهٔ ۴۸۰ پیکسل موبایل */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const limit = checkRateLimit(request, "admin-image-upload", 30, 60 * 60_000, guard.admin.id);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد بارگذاری‌ها زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, message: "فایلی انتخاب نشده است." }, { status: 400 });
  }
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json({ ok: false, message: "فقط تصویر JPG/PNG/WebP/AVIF مجاز است." }, { status: 400 });
  }
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ ok: false, message: "حجم تصویر باید کمتر از ۵ مگابایت باشد." }, { status: 400 });
  }
  if (!(await hasValidFileSignature(file))) {
    return NextResponse.json({ ok: false, message: "محتوای فایل با نوع تصویر اعلام‌شده سازگار نیست." }, { status: 400 });
  }

  const input = Buffer.from(await file.arrayBuffer());
  const primary = await encodeWebp(input, 800);
  if (!primary) {
    return NextResponse.json({ ok: false, message: "پردازش تصویر انجام نشد؛ فایل تصویری سالم JPG، PNG یا WebP انتخاب کنید." }, { status: 400 });
  }
  const mobile = await encodeWebp(input, 480);
  if (!mobile) {
    return NextResponse.json({ ok: false, message: "پردازش تصویر انجام نشد؛ فایل تصویری سالم JPG، PNG یا WebP انتخاب کنید." }, { status: 400 });
  }

  const base = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const path = `${base}.webp`;
  const mobilePath = `${base}-480.webp`;
  try {
    await saveFile("media", path, primary.data);
    await saveFile("media", mobilePath, mobile.data);
  } catch {
    await removeFile("media", path);
    await removeFile("media", mobilePath);
    return NextResponse.json({ ok: false, message: "بارگذاری تصویر ناموفق بود؛ دسترسی نوشتن دیسک را بررسی کنید." }, { status: 503 });
  }

  const url = publicUrl("media", path);
  const url480 = publicUrl("media", mobilePath);
  await logAdminAction(guard.admin.id, "upload_image", "product_image", null, null, {
    path,
    smallPath: mobilePath,
    width: primary.width,
    height: primary.height,
    bytes: primary.data.byteLength,
    smallBytes: mobile.data.byteLength
  }, requestMeta(request));
  return NextResponse.json({
    ok: true,
    url,
    url480,
    path,
    mobilePath,
    width: primary.width,
    height: primary.height,
    bytes: primary.data.byteLength,
    mobileBytes: mobile.data.byteLength,
    message: "تصویر به WebP ۸۰۰ و ۴۸۰ پیکسل تبدیل و ذخیره شد."
  });
}
