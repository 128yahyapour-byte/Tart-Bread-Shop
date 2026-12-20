import Link from "next/link";
import LoginForm from "@/components/auth/LoginForm";
import { normalizeReferralCode } from "@/lib/referrals";

export const metadata = { title: "ورود" };

export default function LoginPage({ searchParams }: { searchParams?: { ref?: string } }) {
  const referralCode = normalizeReferralCode(searchParams?.ref ?? "");
  return (
    <div className="mx-auto grid min-h-[70vh] max-w-6xl place-items-center px-5 py-12">
      <div className="w-full max-w-md text-center">
        <p className="text-xs font-bold text-tart-red-dark">حساب کاربری نان تارت</p>
        <h1 className="mb-7 mt-1 text-3xl font-extrabold">به تارت خوش آمدید.</h1>
        <LoginForm initialReferralCode={referralCode} />
        <p className="mt-6 text-xs leading-6 text-tart-muted">
          با ورود، تاریخچهٔ سفارش‌ها، نشانی‌های ذخیره‌شده و تخفیف‌های اختصاصی در دسترس شماست.
        </p>
        <p className="mt-2 text-xs leading-6 text-tart-muted">
          کسب‌وکار هستید؟{" "}
          <Link href="/b2b/register" className="inline-flex min-h-11 items-center font-bold text-tart-red-dark">
            ثبت‌نام خریدار عمده
          </Link>
        </p>
        <p className="mt-3 text-xs">
          <Link href="/" className="inline-flex min-h-11 items-center font-bold text-tart-red-dark">بازگشت به صفحهٔ اصلی</Link>
        </p>
      </div>
    </div>
  );
}
