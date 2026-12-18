import { requireAdmin } from "@/lib/auth/admin";
import { tehranToday } from "@/lib/admin/tehran";
import FlourManager from "@/components/admin/FlourManager";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "دفتر تحویل آرد | پنل مدیریت نان تارت",
  robots: { index: false, follow: false }
};

export default async function FlourPage() {
  await requireAdmin("staff");
  return <FlourManager initialDate={tehranToday()} />;
}
