import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiAdmin, isGuardError } from "@/lib/auth/api";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { ALL_PERMISSION_KEYS, normalizeStoredPermissions } from "@/lib/auth/permissions";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  userId: z.string().uuid("عضو تیم را انتخاب کنید."),
  permissions: z.array(z.string()).nullable()
});

/** ذخیرهٔ مجوزهای دقیق یک عضو تیم؛ null یعنی بازگشت به پیش‌فرض نقش */
export async function PATCH(request: Request) {
  const guard = await requireApiAdmin("super_admin");
  if (isGuardError(guard)) return guard;
  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: false, message: "پایگاه‌داده متصل نیست." }, { status: 503 });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: parsed.error.issues[0]?.message ?? "درخواست مجوزها معتبر نیست." },
      { status: 400 }
    );
  }
  const { userId } = parsed.data;

  let normalized: string[] | null = null;
  if (parsed.data.permissions !== null) {
    const cleaned = parsed.data.permissions.map((item) => item.trim()).filter(Boolean);
    const invalid = cleaned.find((key) => key !== "*" && !ALL_PERMISSION_KEYS.includes(key));
    if (invalid) {
      return NextResponse.json({ ok: false, message: `مجوز «${invalid}» شناخته نشد.` }, { status: 400 });
    }
    if (cleaned.includes("*")) {
      normalized = [...ALL_PERMISSION_KEYS];
    } else {
      normalized = [...new Set(cleaned)];
    }
  }

  if (userId === guard.admin.id) {
    return NextResponse.json(
      { ok: false, message: "نمی‌توانید مجوزهای حساب جاری خود را تغییر دهید؛ با حساب مدیر ارشد دیگری این کار را انجام دهید." },
      { status: 409 }
    );
  }

  const { data: before, error: readError } = await supabase
    .from("admin_users")
    .select("id, email, full_name, role, is_active, permissions")
    .eq("id", userId)
    .maybeSingle();
  if (readError) {
    return NextResponse.json({ ok: false, message: "خواندن حساب کاربری ناموفق بود." }, { status: 503 });
  }
  if (!before) {
    return NextResponse.json({ ok: false, message: "حساب کاربری پیدا نشد." }, { status: 404 });
  }
  if (before.role === "super_admin") {
    return NextResponse.json(
      { ok: false, message: "مدیر ارشد همیشه به همهٔ مجوزها دسترسی دارد؛ تغییر مجوز او لازم نیست." },
      { status: 409 }
    );
  }

  const beforePermissions = normalizeStoredPermissions(before.permissions);
  if (
    (beforePermissions === null && normalized === null) ||
    (beforePermissions !== null && normalized !== null && beforePermissions.length === normalized.length && beforePermissions.every((key) => normalized!.includes(key)))
  ) {
    return NextResponse.json(
      { ok: true, message: "مجوزها بدون تغییر بود.", user: { ...before, permissions: beforePermissions } },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  }

  const { data: user, error: updateError } = await supabase
    .from("admin_users")
    .update({ permissions: normalized })
    .eq("id", before.id)
    .eq("role", before.role)
    .select("id, email, full_name, role, is_active, permissions")
    .maybeSingle();
  if (updateError) {
    return NextResponse.json({ ok: false, message: "ذخیرهٔ مجوزها ناموفق بود؛ دوباره تلاش کنید." }, { status: 503 });
  }
  if (!user) {
    return NextResponse.json({ ok: false, message: "حساب هم‌زمان تغییر کرده است؛ صفحه را تازه کنید." }, { status: 409 });
  }

  await logAdminAction(
    guard.admin.id,
    "update_admin_permissions",
    "admin_user",
    user.id,
    { email: before.email, full_name: before.full_name, role: before.role, permissions: beforePermissions },
    { email: user.email, full_name: user.full_name, role: user.role, permissions: normalized },
    requestMeta(request)
  );

  return NextResponse.json(
    {
      ok: true,
      message: normalized === null
        ? "مجوزها به پیش‌فرض نقش برگشت."
        : normalized.length
          ? "مجوزهای دقیق ذخیره شد."
          : "همهٔ مجوزها از این عضو برداشته شد.",
      user: { ...user, permissions: normalized }
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
