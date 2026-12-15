import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getCustomerSession } from "@/lib/auth/session";
import { zodFirstError, profileSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** ویرایش پروفایل مشتری واردشده */
export async function PATCH(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد شوید." }, { status: 401 });
  }
  const body = await request.json().catch(() => null);
  const parsed = profileSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const { full_name, email, birthday, gender, marketing_optin } = parsed.data;
  const update: Record<string, unknown> = { full_name };
  if (email !== undefined) update.email = email || null;
  if (birthday) update.birthday = birthday;
  if (gender) update.gender = gender;
  if (marketing_optin !== undefined) update.marketing_optin = marketing_optin;

  // ایمیل نباید به حساب دیگری تعلق داشته باشد
  if (email) {
    const { data: taken } = await supabase
      .from("customers")
      .select("id")
      .eq("email", email)
      .neq("id", session.customer.id)
      .maybeSingle();
    if (taken) {
      return NextResponse.json({ ok: false, message: "این ایمیل قبلاً ثبت شده است." }, { status: 409 });
    }
  }

  const { error } = await supabase.from("customers").update(update).eq("id", session.customer.id);
  if (error) return NextResponse.json({ ok: false, message: "ذخیرهٔ پروفایل ناموفق بود." }, { status: 500 });
  return NextResponse.json({ ok: true, message: "پروفایل ذخیره شد." });
}
