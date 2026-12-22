import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/auth/session";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import AddressesManager from "@/components/auth/AddressesManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "نشانی‌های من" };

export default async function AddressesPage() {
  const session = await getCustomerSession();
  if (!session) redirect("/login?next=/account/addresses");
  const supabase = getSupabaseAdmin();
  const { data } = supabase
    ? await supabase
        .from("customer_addresses")
        .select("*")
        .eq("customer_id", session!.customer.id)
        .order("created_at", { ascending: false })
    : { data: [] };

  return <AddressesManager initial={(data as any[]) ?? []} />;
}
