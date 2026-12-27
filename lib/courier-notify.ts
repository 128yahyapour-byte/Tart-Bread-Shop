import type { DbClient } from "@/lib/db-client";
import { sendSms } from "@/lib/auth/sms";

/** پیامک اطلاعات سفارش تازه به پیک؛ هر خطا بی‌صدا برمی‌گردد و مانع سپردن سفارش نمی‌شود. */
export async function notifyCourierAssignment(
  supabase: DbClient | null,
  courierId: string | null | undefined,
  order: { orderNumber: string; slot?: string | null; address?: string | null; deliveryDate?: string | null }
): Promise<{ sent: boolean }> {
  if (!supabase || !courierId) return { sent: false };
  try {
    const { data: courier } = await supabase
      .from("delivery_persons")
      .select("full_name, phone, is_active")
      .eq("id", courierId)
      .maybeSingle();
    const phone = String(courier?.phone ?? "").trim();
    if (!phone || courier?.is_active === false) return { sent: false };
    const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir").replace(/\/$/, "");
    const address = String(order.address ?? "").trim();
    const shortAddress = address.length > 62 ? `${address.slice(0, 62)}…` : address;
    const lines = [
      `سفارش تازه برای شما: ${order.orderNumber}`,
      order.slot ? `بازهٔ تحویل: ${order.slot}` : "",
      order.deliveryDate ? `روز تحویل: ${order.deliveryDate}` : "",
      shortAddress ? `نشانی: ${shortAddress}` : "",
      `پنل پیک: ${site}/courier`
    ].filter(Boolean);
    const result = await sendSms(phone, lines.join("\n"), "courier");
    return { sent: result.sent };
  } catch {
    return { sent: false };
  }
}

export function courierAssignmentMessage(orderNumber: string, slot?: string | null): string {
  return `سفارش «${orderNumber}» به شما سپرده شد${slot ? ` — بازهٔ ${slot}` : ""}.`;
}
