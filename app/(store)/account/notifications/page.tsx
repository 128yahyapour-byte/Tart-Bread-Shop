import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import NotificationsCenter from "@/components/account/NotificationsCenter";
import {
  getUnreadNotificationCount,
  loadCustomerNotifications,
  type CustomerNotification
} from "@/lib/notifications-center";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "اعلان‌های من | نان تارت کاشمر",
  robots: { index: false }
};

export default async function NotificationsPage() {
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  let notifications: CustomerNotification[] = [];
  let hasMore = false;
  let unreadCount = 0;

  if (supabase) {
    unreadCount = await getUnreadNotificationCount(supabase, session!.customer.id);
    try {
      const result = await loadCustomerNotifications(supabase, session!.customer.id, 0);
      notifications = result.notifications;
      hasMore = result.hasMore;
    } catch {
      notifications = [];
      hasMore = false;
    }
  }

  return (
    <NotificationsCenter
      initialNotifications={notifications}
      initialHasMore={hasMore}
      initialUnreadCount={unreadCount}
    />
  );
}
