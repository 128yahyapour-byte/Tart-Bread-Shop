import { redirect } from "next/navigation";
import AdminLoginForm from "@/components/auth/AdminLoginForm";
import { getAdminSession } from "@/lib/auth/session";

export const dynamic = "force-dynamic";
export const metadata = { title: "ورود مدیر | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default async function AdminLoginPage({ searchParams }: { searchParams?: { next?: string } }) {
  const next = typeof searchParams?.next === "string" && searchParams.next.startsWith("/") && !searchParams.next.startsWith("//")
    ? searchParams.next
    : undefined;
  const session = await getAdminSession(false);
  if (session) redirect(next && next.startsWith("/admin") === false ? next : "/admin");

  return (
    <div className="grid min-h-screen place-items-center bg-tart-cream px-5">
      <div className="w-full max-w-md text-center">
        <div className="mb-5 flex items-center justify-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-tart-red font-latin text-[12px] font-bold text-white">TART</span>
          <div className="text-right">
            <strong className="block text-sm">پنل مدیریت نان تارت</strong>
            <small className="font-latin text-[9px] tracking-[0.2em] text-tart-muted">TART BREAD · ADMIN</small>
          </div>
        </div>
        <AdminLoginForm next={next} />
      </div>
    </div>
  );
}
