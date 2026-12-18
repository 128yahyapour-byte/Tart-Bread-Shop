import { requireAdmin } from "@/lib/auth/admin";
import { getBakeBoardData } from "@/lib/bake-board";
import { formatJalali } from "@/lib/jalali";
import { faNumber } from "@/lib/money";
import BakeBoard from "@/components/admin/BakeBoard";

export const dynamic = "force-dynamic";
export const metadata = { title: "تختهٔ پخت امروز | پنل مدیریت نان تارت", robots: { index: false } };

export default async function BakeBoardPage() {
  await requireAdmin("staff");
  const { data: board, error } = await getBakeBoardData();

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-bold text-tart-red-dark">آشپزخانه</p>
        <h1 className="mt-1 text-2xl font-extrabold">تختهٔ پخت امروز</h1>
        <p className="mt-1 max-w-3xl text-sm leading-6 text-tart-muted">
          {board
            ? `${formatJalali(`${board.date}T12:00:00+03:30`, true)} · ${faNumber(board.total)} سفارش در جریان؛ `
            : ""}
          سفارش‌های تأییدشده تا در مسیر ارسال، به تفکیک بازهٔ تحویل (صبح، ظهر، عصر) و روش (حضوری یا پیک). هر دکمه سفارش را به وضعیت بعدی می‌برد.
        </p>
      </header>

      {board ? (
        <BakeBoard initialBoard={board} />
      ) : (
        <p role="alert" className="rounded-2xl border border-dashed border-tart-gold/40 bg-tart-gold/8 p-4 text-sm leading-7 text-tart-brown">
          {error ?? "خواندن تختهٔ پخت انجام نشد؛ دوباره تلاش کنید."}
        </p>
      )}
    </div>
  );
}
