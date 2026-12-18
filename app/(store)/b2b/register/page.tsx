import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getB2BBuyer } from "@/lib/b2b";
import B2BRegisterForm from "@/components/account/B2BRegisterForm";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "ثبت‌نام خریدار عمده | نان تارت کاشمر",
  description: "ثبت‌نام کسب‌وکارها به‌عنوان خریدار عمده نان از نانوایی‌های کاشمر با قیمت عمده، کد پیگیری و تحویل حضوری یا پیک."
};

export default async function B2BRegisterPage() {
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  const buyer = session && supabase ? await getB2BBuyer(supabase, session.customer.id) : null;
  if (buyer?.status === "approved") redirect("/account/b2b");

  return (
    <div className="mx-auto grid min-h-[70vh] max-w-6xl place-items-center px-5 py-12">
      <div className="w-full max-w-xl text-center">
        <p className="text-xs font-bold text-tart-red-dark">خرید عمده نان تارت</p>
        <h1 className="mb-3 mt-1 text-3xl font-extrabold">ثبت‌نام خریدار عمده</h1>
        <p className="mx-auto mb-7 max-w-lg text-sm leading-7 text-tart-muted">
          کسب‌وکارها با ثبت مشخصات و تأیید شمارهٔ موبایل، می‌توانند از چند نانوایی کاشمر نان را با قیمت عمده سفارش دهند.
        </p>
        <B2BRegisterForm initialPhone={session?.customer.phone ?? ""} />
        <p className="mt-3 text-xs">
          <Link href="/b2b" className="font-bold text-tart-red-dark">
            دیدن نانوایی‌های کاشمر
          </Link>
        </p>
      </div>
    </div>
  );
}
