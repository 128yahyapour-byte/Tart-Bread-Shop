import Link from "next/link";
import AdminForgotPasswordForm from "@/components/auth/AdminForgotPasswordForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "بازیابی رمز مدیر | پنل مدیریت نان تارت", robots: { index: false, follow: false } };

export default function AdminForgotPasswordPage() {
  return (
    <div className="grid min-h-screen place-items-center bg-tart-cream px-5 py-12">
      <div className="w-full max-w-md text-center">
        <div className="mb-5 flex items-center justify-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-tart-red font-latin text-[12px] font-bold text-white">TART</span>
          <div className="text-right">
            <strong className="block text-sm">بازیابی رمز پنل مدیریت</strong>
            <small className="font-latin text-[9px] tracking-[0.2em] text-tart-muted">TART BREAD · ADMIN</small>
          </div>
        </div>
        <AdminForgotPasswordForm />
        <p className="mt-5 text-xs">
          <Link href="/admin/login" className="font-bold text-tart-red-dark">بازگشت به ورود مدیر</Link>
        </p>
      </div>
    </div>
  );
}
