import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import NotificationsCenter from "@/components/account/NotificationsCenter";
import PushNotificationSettings from "@/components/account/PushNotificationSettings";
import {
  getUnreadNotificationCount,
  loadCustomerNotifications,
  type CustomerNotification
} from "@/lib/notifications-center";
import {
  isWebPushConfigured,
  listPushDevices,
  webPushPublicKey,
  type PushDevice
} from "@/lib/web-push";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "اعلان‌های من",
  robots: { index: false }
};

export default async function NotificationsPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/notifications");
  const supabase = getSupabaseAdmin();
  let notifications: CustomerNotification[] = [];
  let hasMore = false;
  let unreadCount = 0;
  let pushDevices: PushDevice[] = [];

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
    try {
      pushDevices = await listPushDevices(supabase, session!.customer.id);
    } catch {
      pushDevices = [];
    }
  }

  return (
    <div className="space-y-6">
      <PushNotificationSettings
        initialDevices={pushDevices}
        configured={isWebPushConfigured()}
        publicKey={webPushPublicKey()}
      />
      <NotificationsCenter
        initialNotifications={notifications}
        initialHasMore={hasMore}
        initialUnreadCount={unreadCount}
      />
    </div>
  );
}
