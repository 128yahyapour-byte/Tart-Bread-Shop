import { getSupabaseAdmin } from "@/lib/supabase/server";
import { sendSms } from "@/lib/auth/sms";
import { sendNotificationEmail } from "@/lib/email";
import { orderStatusMessage } from "@/lib/order";
import { sendWebPushToCustomer } from "@/lib/web-push";

/** پیامک، ایمیل و اعلان فشاری اختیاری برای ثبت سفارش و هر تغییر وضعیت؛ خطای هر کدام مانع بقیه نمی‌شود. */
export async function notifyOrderStatus(
  orderId: string,
  status: string,
  orderNumber: string,
  phone: string,
  email?: string | null,
  customerName?: string
): Promise<{ smsSent: boolean; emailSent: boolean; pushSent: number }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { smsSent: false, emailSent: false, pushSent: 0 };
  const message = orderStatusMessage(orderNumber, status);
  const subject = status === "new" ? `ثبت سفارش ${orderNumber} در نان تارت` : `به‌روزرسانی سفارش ${orderNumber}`;
  const emailText = `سلام${customerName ? ` ${customerName}` : ""}،\n${message}\nشمارهٔ سفارش: ${orderNumber}\nپیگیری: ${process.env.NEXT_PUBLIC_SITE_URL ?? "https://nantart.ir"}/orders/${orderNumber}`;

  // اعلان داخل سیستم و فشاری فقط برای مشتری عضو (مهمان شناسه ندارد)
  const { data: order } = await supabase.from("orders").select("customer_id").eq("id", orderId).maybeSingle();
  const pushTask = order?.customer_id
    ? sendWebPushToCustomer(
        order.customer_id,
        {
          title: `وضعیت سفارش ${orderNumber}`,
          body: message,
          link: `/orders/${orderNumber}`,
          tag: `order-${orderNumber}`
        },
        supabase
      ).catch(() => ({ sent: 0, failed: 0, removed: 0 }))
    : Promise.resolve({ sent: 0, failed: 0, removed: 0 });

  const [sms, emailResult, push] = await Promise.all([
    sendSms(phone, message, "order_status"),
    sendNotificationEmail(email, subject, emailText),
    pushTask
  ]);

  if (order?.customer_id) {
    try {
      await supabase.from("notifications").insert({
        user_type: "customer",
        user_id: order.customer_id,
        type: "order_status",
        title: message,
        link: `/orders/${orderNumber}`,
        priority: "normal"
      });
    } catch {
      // خطای اعلان درون‌برنامه‌ای نباید وضعیت سفارش یا ارسال‌های دیگر را متوقف کند.
    }
  }
  return { smsSent: sms.sent, emailSent: emailResult, pushSent: push.sent };
}
