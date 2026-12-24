import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getRelatedBreads } from "@/lib/related-breads";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  ids: z.string().min(1),
  exclude: z.string().optional()
});

function splitIds(raw: string | undefined): string[] {
  if (!raw) return [];
  return [...new Set(raw.split(",").map((value) => value.trim()).filter(Boolean))];
}

/** پیشنهاد «همراه با این نان» برای صفحهٔ محصول و سبد خرید */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const parsed = querySchema.safeParse({
    ids: params.get("ids") ?? "",
    exclude: params.get("exclude") ?? undefined
  });
  if (!parsed.success) return NextResponse.json({ ok: true, items: [] });

  const supabase = getSupabaseAdmin();
  if (!supabase) return NextResponse.json({ ok: true, items: [] });

  const items = await getRelatedBreads(supabase, splitIds(parsed.data.ids), splitIds(parsed.data.exclude));
  return NextResponse.json({ ok: true, items }, { headers: { "Cache-Control": "private, no-store" } });
}
