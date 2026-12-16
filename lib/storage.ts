import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";

/**
 * ذخیره‌سازی فایل روی دیسک سرور شخصی (دیسک متصل به اپ لیارا).
 * جایگزین کامل باکت‌های Supabase: مسیر پایه از UPLOAD_DIR می‌آید
 * (پیش‌فرض /data/media) و هیچ سرویس بیرونی در مسیر آپلود یا خواندن نیست.
 */

export type StorageBucket = "media" | "payment-receipts";

const BUCKETS: StorageBucket[] = ["media", "payment-receipts"];

export function uploadRoot(): string {
  return process.env.UPLOAD_DIR || "/data/media";
}

function safePath(bucket: StorageBucket, path: string): string {
  if (!BUCKETS.includes(bucket)) throw new Error("باکت نامعتبر است");
  const cleaned = normalize(path).replace(/^([.]{2}(\/|\\|$))+/, "");
  if (!cleaned || cleaned.startsWith("..") || cleaned.includes(`..${sep}`)) throw new Error("مسیر فایل نامعتبر است");
  return join(uploadRoot(), bucket, cleaned);
}

/** نوشتن فایل روی دیسک؛ پوشه‌های میانی خودکار ساخته می‌شوند. */
export async function saveFile(bucket: StorageBucket, path: string, bytes: Buffer): Promise<void> {
  const target = safePath(bucket, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, bytes);
}

export async function readStoredFile(bucket: StorageBucket, path: string): Promise<Buffer> {
  return readFile(safePath(bucket, path));
}

export async function removeFile(bucket: StorageBucket, path: string): Promise<void> {
  try {
    await unlink(safePath(bucket, path));
  } catch {
    /* فایل نبودن مانع ادامهٔ کار نیست */
  }
}

/** نشانی عمومی تصاویر محصولات؛ از خود اپ سرو می‌شود. */
export function publicUrl(bucket: StorageBucket, path: string): string {
  if (bucket !== "media") throw new Error("این باکت نشانی عمومی ندارد");
  return `/media/${path.replace(/^\/+/, "")}`;
}

/** آیا فایل‌ها روی دیسک قابل نوشتن هستند؟ (برای پیام فارسی در پنل) */
export function isStorageConfigured(): boolean {
  return Boolean(process.env.UPLOAD_DIR || process.env.NODE_ENV !== "production");
}
