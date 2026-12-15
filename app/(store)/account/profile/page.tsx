import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import ProfileForm from "@/components/auth/ProfileForm";

export const dynamic = "force-dynamic";
export const metadata = { title: "پروفایل | نان تارت کاشمر" };

export default async function ProfilePage() {
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  const { data } = supabase
    ? await supabase
        .from("customers")
        .select("full_name, email, birthday, gender, marketing_optin, password_hash")
        .eq("id", session!.customer.id)
        .maybeSingle()
    : { data: null };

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
    />
  );
}
