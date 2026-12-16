import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendSms } from "@/lib/auth/sms";
import { sendNotificationEmail } from "@/lib/email";
import { orderStatusMessage } from "@/lib/order";

/** پیامک و ایمیل اختیاری برای ثبت سفارش و هر تغییر وضعیت؛ SMS بدون کلید در sms_log ثبت می‌شود. */
export async function notifyOrderStatus(
  orderId: string,
  status: string,
  orderNumber: string,
  phone: string,
  email?: string | null,
  customerName?: string
): Promise<{ smsSent: boolean; emailSent: boolean }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { smsSent: false, emailSent: false };
  const message = orderStatusMessage(orderNumber, status);
  const subject = status === "new" ? `ثبت سفارش ${orderNumber} در نان تارت` : `به‌روزرسانی سفارش ${orderNumber}`;
  const emailText = `سلام${customerName ? ` ${customerName}` : ""}،\n${message}\nشمارهٔ سفارش: ${orderNumber}\nپیگیری: ${process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir"}/orders/${orderNumber}`;
  const [sms, emailResult] = await Promise.all([
    sendSms(phone, message, "order_status"),
    sendNotificationEmail(email, subject, emailText)
  ]);

  // اعلان داخل سیستم فقط برای مشتری عضو (مهمان شناسه ندارد)
  const { data: order } = await supabase.from("orders").select("customer_id").eq("id", orderId).maybeSingle();
  if (order?.customer_id) {
    await supabase.from("notifications").insert({
      user_type: "customer",
      user_id: order.customer_id,
      type: "order_status",
      title: message,
      link: `/orders/${orderNumber}`,
      priority: "normal"
    });
  }
  return { smsSent: sms.sent, emailSent: emailResult };
}
