import Link from "next/link";
import LoginForm from "@/components/auth/LoginForm";
import { getCustomerSession } from "@/lib/auth/session";
import { normalizeReferralCode } from "@/lib/referrals";

export const dynamic = "force-dynamic";
export const metadata = { title: "ورود" };

/** مقصد بازگشت پس از ورود؛ فقط مسیر داخلی خود سایت پذیرفته می‌شود */
function safeNext(value: string | undefined): string {
  const next = (value ?? "").trim();
  if (!next.startsWith("/") || next.startsWith("//")) return "/account";
  return next;
}

export default async function LoginPage({ searchParams }: { searchParams?: { ref?: string; next?: string } }) {
  /* فرم ورود همیشه دیده می‌شود تا ورود از مسیرهایی مثل تسویه با کد پیامکی تأیید شود؛
     اگر مشتری از قبل نشست داشته باشد، راه میان‌بر ادامه به حساب/تسویه را می‌بیند */
  const session = await getCustomerSession();
  const referralCode = normalizeReferralCode(searchParams?.ref ?? "");
  const continueHref = safeNext(searchParams?.next);
  return (
    <div className="mx-auto grid min-h-[70vh] max-w-6xl place-items-center px-5 py-12">
      <div className="w-full max-w-md text-center">
        <p className="text-xs font-bold text-tart-red-dark">حساب کاربری نان تارت</p>
        <h1 className="mb-7 mt-1 text-3xl font-extrabold">به تارت خوش آمدید.</h1>
        {session && (
          <div className="mb-5 rounded-2xl border border-tart-gold/40 bg-tart-gold/10 px-4 py-3 text-right text-xs leading-6 text-tart-brown">
            <p className="font-bold">
              شما از قبل وارد حساب خود هستید
              {session.customer.phone && (
                <span dir="ltr" className="mr-2 inline-block font-nums">
                  {session.customer.phone}
                </span>
              )}
            </p>
            <p className="mt-1">برای ورود دوباره با کد پیامکی فرم زیر را کامل کنید یا مستقیم ادامه دهید.</p>
            <Link
              href={continueHref}
              className="mt-2 inline-flex min-h-11 items-center font-bold text-tart-red-dark underline underline-offset-4"
            >
              ادامه به حساب
            </Link>
          </div>
        )}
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
