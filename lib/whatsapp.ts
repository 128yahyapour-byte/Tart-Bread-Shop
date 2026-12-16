import { getSupabaseAdmin } from "@/lib/supabase/server";

function normalizeWhatsAppMobile(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  let candidate = value.trim();
  try {
    if (/^https?:\/\//i.test(candidate)) {
      const url = new URL(candidate);
      const pathParts = url.pathname.split("/").filter(Boolean);
      candidate = url.searchParams.get("phone") || pathParts[pathParts.length - 1] || "";
    }
  } catch {
    return null;
  }
  let digits = candidate
    .replace(/[۰-۹]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/\D/g, "");
  if (digits.startsWith("0098")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = `98${digits.slice(1)}`;
  if (!/^989\d{9}$/.test(digits)) return null;
  return digits;
}

export async function getWhatsAppUrl(message = ""): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  try {
    const { data } = await supabase.from("settings").select("value").eq("key", "social").maybeSingle();
    const settings = data?.value as { whatsapp?: unknown } | undefined;
    const phone = normalizeWhatsAppMobile(settings?.whatsapp);
    if (!phone) return null;
    return `https://wa.me/${phone}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
  } catch {
    return null;
  }
}
