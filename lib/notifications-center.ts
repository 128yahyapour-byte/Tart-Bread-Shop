import type { DbClient } from "@/lib/db-client";

export const NOTIFICATIONS_PAGE_SIZE = 20;

export type CustomerNotification = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  icon: string | null;
  priority: string;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
};

/** تعداد اعلان‌های خوانده‌نشدهٔ همین مشتری برای زنگ حساب */
export async function getUnreadNotificationCount(
  supabase: DbClient,
  customerId: string
): Promise<number> {
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_type", "customer")
    .eq("user_id", customerId)
    .eq("is_read", false);
  if (error) return 0;
  return count ?? 0;
}

/** صفحه‌ای از اعلان‌های همین مشتری، جدیدترین اول؛ یک ردیف بیشتر خوانده می‌شود تا وجود صفحهٔ بعد معلوم شود. */
export async function loadCustomerNotifications(
  supabase: DbClient,
  customerId: string,
  offset = 0,
  limit = NOTIFICATIONS_PAGE_SIZE
): Promise<{ notifications: CustomerNotification[]; hasMore: boolean }> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit) || NOTIFICATIONS_PAGE_SIZE));
  const safeOffset = Math.max(0, Math.floor(offset) || 0);
  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, title, body, link, icon, priority, is_read, read_at, created_at")
    .eq("user_type", "customer")
    .eq("user_id", customerId)
    .order("created_at", { ascending: false })
    .range(safeOffset, safeOffset + safeLimit);
  if (error) throw new Error("اعلان‌ها بارگذاری نشد؛ دوباره تلاش کنید.");
  const rows = (data ?? []) as CustomerNotification[];
  return {
    notifications: rows.slice(0, safeLimit),
    hasMore: rows.length > safeLimit
  };
}
