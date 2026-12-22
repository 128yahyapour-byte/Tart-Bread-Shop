import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import ProfileForm from "@/components/auth/ProfileForm";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";
export const metadata = { title: "پروفایل" };

export default async function ProfilePage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/profile");
  const supabase = getSupabaseAdmin();
  const [{ data }, { data: codeData }] = supabase
    ? await Promise.all([
        supabase
          .from("customers")
          .select("full_name, email, birthday, gender, marketing_optin, password_hash, referral_code")
          .eq("id", session!.customer.id)
          .maybeSingle(),
        supabase.rpc("ensure_customer_referral_code", { p_customer: session!.customer.id })
      ])
    : [{ data: null }, { data: null }];
  const referralCode =
    (typeof codeData === "string" && codeData) || (data?.referral_code as string | undefined) || "";
  const shareLink = referralCode
    ? `${env.siteUrl.replace(/\/$/, "")}/login?ref=${encodeURIComponent(referralCode)}`
    : "";

  return (
    <ProfileForm
      profile={{
        full_name: data?.full_name ?? session!.customer.full_name,
        email: data?.email ?? null,
        birthday: data?.birthday ?? null,
        gender: data?.gender ?? null,
        marketing_optin: data?.marketing_optin ?? false,
        has_password: Boolean(data?.password_hash)
      }}
      referral={{ code: referralCode, link: shareLink }}
    />
  );
}
