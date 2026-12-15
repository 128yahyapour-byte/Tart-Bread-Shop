/** نمودار میله‌ای ۳۰ روزه با SVG خالص — بدون وابستگی بیرونی */
export default function SalesChart({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const width = 720;
  const height = 200;
  const gap = 6;
  const barWidth = data.length ? (width - gap * (data.length - 1)) / data.length : 0;
  const fa = (n: number) => n.toLocaleString("fa-IR", { useGrouping: false });

  return (
    <figure className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <figcaption className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-extrabold">فروش ۳۰ روز اخیر (تومان)</h2>
        <span className="text-[11px] text-tart-muted">بدون سفارش‌های لغوشده</span>
      </figcaption>
      <svg viewBox={`0 0 ${width} ${height + 34}`} className="w-full" role="img" aria-label="نمودار فروش ۳۰ روز اخیر">
        <line x1="0" y1={height} x2={width} y2={height} stroke="rgba(26,26,26,.12)" strokeWidth="1" />
        {data.map((day, index) => {
          const h = day.value > 0 ? Math.max(3, (day.value / max) * (height - 12)) : 0;
          const x = index * (barWidth + gap);
          return (
            <g key={index}>
              <rect
                x={x}
                y={height - h}
                width={barWidth}
                height={h}
                rx="4"
                fill={day.value > 0 ? "#d92626" : "#f5e6d3"}
                opacity={day.value > 0 ? 0.85 : 1}
              />
              {index % 5 === 0 && (
                <text x={x + barWidth / 2} y={height + 16} textAnchor="middle" fontSize="9" fill="#6b6b6b">
                  {day.label}
                </text>
              )}
              {day.value > 0 && barWidth > 16 && (
                <title>{`${day.label}: ${fa(day.value)} تومان`}</title>
              )}
            </g>
          );
        })}
        <text x="0" y={height + 30} fontSize="9" fill="#6b6b6b">
          {data[0]?.label}
        </text>
        <text x={width} y={height + 30} fontSize="9" fill="#6b6b6b" textAnchor="end">
          {data[data.length - 1]?.label}
        </text>
      </svg>
      {data.every((d) => d.value === 0) && (
        <p className="mt-2 text-center text-xs text-tart-muted">هنوز سفارشی در این بازه ثبت نشده است.</p>
      )}
    </figure>
  );
}
