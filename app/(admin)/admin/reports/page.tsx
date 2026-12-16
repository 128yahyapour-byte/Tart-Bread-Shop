import ReportsDashboard from "@/components/admin/ReportsDashboard";
import { requireAdmin } from "@/lib/auth/admin";
import { defaultReportRange } from "@/lib/reports";

export const dynamic = "force-dynamic";
export const metadata = { title: "گزارش‌ها | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default async function AdminReportsPage() {
  await requireAdmin("accountant");
  const range = defaultReportRange();
  return <ReportsDashboard initialFrom={range.from} initialTo={range.to} />;
}
