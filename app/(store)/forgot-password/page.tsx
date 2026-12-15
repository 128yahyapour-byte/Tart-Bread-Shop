import Link from "next/link";
import ForgotPasswordForm from "@/components/auth/ForgotPasswordForm";

export const metadata = { title: "بازیابی رمز عبور | نان تارت کاشمر" };

export default function ForgotPasswordPage() {
  return (
    <div className="mx-auto grid min-h-[70vh] max-w-6xl place-items-center px-5 py-12">
      <div className="w-full max-w-md text-center">
        <p className="text-xs font-bold text-tart-red-dark">بازیابی رمز عبور</p>
        <h1 className="mb-7 mt-1 text-3xl font-extrabold">رمز جدید بسازید.</h1>
        <ForgotPasswordForm />
        <p className="mt-6 text-xs">
          <Link href="/login" className="font-bold text-tart-red-dark">بازگشت به ورود</Link>
        </p>
      </div>
    </div>
  );
}
