import { NextResponse } from "next/server";
import { z } from "zod";
import { logAdminAction } from "@/lib/auth/audit";
import { requestMeta } from "@/lib/auth/request";
import { zodFirstError } from "@/lib/validation";
import { getBakerySession } from "@/lib/bakery-panel";
import {
  BAKERY_DAY_IDS,
  bakeryDayHoursSchema,
  loadBakeries,
  saveBakeries,
  type BakeryDayId,
  type BakeryDayHours
} from "@/lib/bakeries";

export const dynamic = "force-dynamic";

const dayInputSchema = z.object({
  open: z.boolean({ invalid_type_error: "وضعیت باز بودن روز معتبر نیست." }),
  start: z.string().trim().optional().default(""),
  end: z.string().trim().optional().default("")
});

const bodySchema = z.object({
  hours: z.record(
    z.enum(BAKERY_DAY_IDS, { errorMap: () => ({ message: "روز هفته معتبر نیست." }) }),
    dayInputSchema,
    { invalid_type_error: "ساعت‌های کاری معتبر نیست." }
  )
});

/** ویرایش ساعت کاری هفتگی نانوایی خودِ صاحب نشست — بی‌درنگ در /b2b دیده می‌شود */
export async function POST(request: Request) {
  const session = await getBakerySession();
  if (!session) {
    return NextResponse.json({ ok: false, message: "ابتدا وارد پنل نانوایی شوید." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: zodFirstError(parsed.error) }, { status: 400 });
  }

  const validated: Partial<Record<BakeryDayId, BakeryDayHours>> = {};
  for (const day of BAKERY_DAY_IDS) {
    const input = parsed.data.hours[day];
    if (!input) continue;
    const check = bakeryDayHoursSchema.safeParse(input);
    if (!check.success) {
      const issue = check.error.issues[0];
      return NextResponse.json(
        { ok: false, message: `ساعت کاری «${day}»: ${issue?.message ?? "معتبر نیست."}` },
        { status: 400 }
      );
    }
    validated[day] = { open: check.data.open, start: check.data.start, end: check.data.end };
  }
  if (BAKERY_DAY_IDS.some((day) => !validated[day])) {
    return NextResponse.json(
      { ok: false, message: "ساعت کاری هر هفت روز هفته را کامل بفرستید." },
      { status: 400 }
    );
  }

  let bakeries;
  try {
    bakeries = await loadBakeries();
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "خواندن فهرست نانوایی‌ها انجام نشد." },
      { status: 503 }
    );
  }

  const index = bakeries.findIndex((item) => item.slug === session.bakery.slug);
  if (index === -1) {
    return NextResponse.json({ ok: false, message: "نانوایی شما در فهرست پیدا نشد؛ با پنل مدیریت تماس بگیرید." }, { status: 404 });
  }

  const previousHours = { ...bakeries[index].hours };
  const nextBakeries = [...bakeries];
  nextBakeries[index] = { ...bakeries[index], hours: validated as typeof previousHours };
  try {
    await saveBakeries(nextBakeries);
  } catch (error) {
    return NextResponse.json(
      { ok: false, message: error instanceof Error ? error.message : "ذخیرهٔ ساعت‌های کاری انجام نشد؛ دوباره تلاش کنید." },
      { status: 500 }
    );
  }

  await logAdminAction(
    null,
    "bakery.hours_update",
    "bakery",
    null,
    { bakery: session.bakery.slug, hours: previousHours },
    { hours: validated },
    requestMeta(request)
  );

  return NextResponse.json({ ok: true, message: "ساعت‌های کاری نانوایی ذخیره شد." });
}
