import { NextResponse } from "next/server";
import { readStoredFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif"
};

/**
 * سرو تصاویر محصولات از دیسک سرور (جایگزین باکت عمومی Supabase).
 * نشانی: /media/products/<file>.jpg — همان مسیری که هنگام آپلود ساخته می‌شود.
 * رسیدهای پرداخت خصوصی‌اند و از /api/receipts با احراز هویت مدیر سرو می‌شوند.
 */
export async function GET(_request: Request, { params }: { params: { path: string[] } }) {
  const filePath = (params.path ?? []).join("/");
  if (!filePath || filePath.includes("..")) return new NextResponse("پیدا نشد", { status: 404 });

  try {
    const bytes = await readStoredFile("media", filePath);
    const extension = filePath.split(".").pop()?.toLowerCase() ?? "";
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": TYPES[extension] ?? "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
        "Content-Length": String(bytes.byteLength)
      }
    });
  } catch {
    return new NextResponse("پیدا نشد", { status: 404 });
  }
}