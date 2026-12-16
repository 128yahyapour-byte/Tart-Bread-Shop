import { requireAdmin } from "@/lib/auth/admin";
import { tehranToday } from "@/lib/admin/tehran";
import DeliveryCapacityManager from "@/components/admin/DeliveryCapacityManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "ظرفیت بازه‌های تحویل | پنل مدیریت نان تارت" };

export default async function DeliveryCapacityPage() {
  await requireAdmin("admin");
  return <DeliveryCapacityManager initialDate={tehranToday()} />;
}
