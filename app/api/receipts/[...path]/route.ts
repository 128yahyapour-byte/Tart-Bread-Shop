import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/session";
import { readStoredFile } from "@/lib/storage";

export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf"
};

/**
 * سرو رسیدهای کارت‌به‌کارت از دیسک سرور. برخلاف تصاویر عمومی، این فایل‌ها
 * خصوصی‌اند: فقط مدیر وارد‌شده می‌تواند ببیند.
 */
export async function GET(request: Request, { params }: { params: { path: string[] } }) {
  const session = await getAdminSession();
  if (!session) return new NextResponse("دسترسی غیرمجاز", { status: 401 });

  const filePath = (params.path ?? []).join("/");
  if (!filePath || filePath.includes("..")) return new NextResponse("پیدا نشد", { status: 404 });

  try {
    const bytes = await readStoredFile("payment-receipts", filePath);
    const extension = filePath.split(".").pop()?.toLowerCase() ?? "";
    return new NextResponse(bytes, {
      headers: {
        "Content-Type": TYPES[extension] ?? "application/octet-stream",
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="receipt-${filePath.split("/").pop() ?? "file"}"`,
        "Content-Length": String(bytes.byteLength)
      }
    });
  } catch {
    return new NextResponse("پیدا نشد", { status: 404 });
  }
}
