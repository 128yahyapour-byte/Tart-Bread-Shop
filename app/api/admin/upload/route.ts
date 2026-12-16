import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { checkRateLimit } from "@/lib/auth/rate-limit";
import { hasValidFileSignature } from "@/lib/file-validation";

export const dynamic = "force-dynamic";

const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_SIZE = 5 * 1024 * 1024; // ۵ مگابایت

/** بارگذاری تصویر محصول در Storage عمومی «media» */
export async function POST(request: Request) {
  const guard = await requireApiAdmin("staff");
  if (isGuardError(guard)) return guard;
  const limit = checkRateLimit(request, "admin-image-upload", 30, 60 * 60_000, guard.admin.id);
  if (!limit.allowed) return NextResponse.json({ ok: false, message: "تعداد بارگذاری‌ها زیاد است؛ یک ساعت دیگر دوباره تلاش کنید." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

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

  const ext = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `products/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error: uploadError } = await supabase.storage.from("media").upload(path, file, {
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false
  });
  if (uploadError) {
    return NextResponse.json({ ok: false, message: "بارگذاری تصویر ناموفق بود؛ تنظیمات ذخیره‌سازی را بررسی کنید." }, { status: 503 });
  }

  const { data } = supabase.storage.from("media").getPublicUrl(path);
  await logAdminAction(guard.admin.id, "upload_image", "product_image", null, null, { path }, requestMeta(request));
  return NextResponse.json({ ok: true, url: data.publicUrl, path });
}
