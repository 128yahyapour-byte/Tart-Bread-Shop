import { getCustomerSession } from "@/lib/auth/session";
import CheckoutFlow from "@/components/cart/CheckoutFlow";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { env, isOnlinePaymentAvailable } from "@/lib/env";
import { getCardPaymentDetails } from "@/lib/payment-details";

export const dynamic = "force-dynamic";
export const metadata = { title: "تسویه سفارش", robots: { index: false } };

export default async function CheckoutPage() {
  const session = await getCustomerSession();
  const supabase = getSupabaseAdmin();
  const [{ data: zones }, { data: paymentSetting }, { data: pendingReferral }, { data: wholesaleTerms }] = supabase
    ? await Promise.all([
        supabase.from("delivery_zones").select("id, name, base_cost, free_delivery_threshold, cash_on_delivery_enabled").eq("is_active", true).order("sort_order"),
        supabase.from("settings").select("value").eq("key", "payment").maybeSingle(),
        session
          ? supabase
              .from("customer_referrals")
              .select("code, status")
              .eq("referred_customer_id", session.customer.id)
              .eq("status", "pending")
              .maybeSingle()
          : Promise.resolve({ data: null }),
        session
          ? supabase.from("wholesale_customer_terms").select("is_active, payment_methods, credit_limit, payment_due_days").eq("customer_id", session.customer.id).maybeSingle()
          : Promise.resolve({ data: null })
      ])
    : [{ data: [] }, { data: null }, { data: null }, { data: null }];
  const cardPaymentDetails = getCardPaymentDetails(paymentSetting?.value);
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <p className="text-xs font-bold text-tart-red-dark">گام آخر</p>
      <h1 className="mb-7 mt-1 text-[clamp(1.875rem,4.2vw,2rem)] font-extrabold">تسویه سفارش</h1>
      <CheckoutFlow
        session={
          session
            ? { name: session.customer.full_name, phone: session.customer.phone, email: session.customer.email }
            : null
        }
        zones={(zones ?? []).map((zone) => ({
          id: zone.id,
          name: zone.name,
          baseCost: Number(zone.base_cost ?? 0),
          freeDeliveryThreshold: zone.free_delivery_threshold === null ? null : Number(zone.free_delivery_threshold),
          cashOnDeliveryEnabled: Boolean(zone.cash_on_delivery_enabled)
        }))}
        onlinePaymentAvailable={isOnlinePaymentAvailable()}
        paymentTestMode={env.paymentTestMode}
        cardPaymentDetails={cardPaymentDetails}
        wholesaleTerms={wholesaleTerms?.is_active ? {
          paymentMethods: wholesaleTerms.payment_methods ?? [],
          creditLimit: Number(wholesaleTerms.credit_limit ?? 0),
          paymentDueDays: Number(wholesaleTerms.payment_due_days ?? 14)
        } : null}
        initialReferralCode={pendingReferral?.code ?? ""}
        referralLocked={Boolean(pendingReferral?.code)}
      />
    </div>
  );
}
