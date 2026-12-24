/** نمودار میله‌ای ۳۰ روزه با SVG خالص — بدون وابستگی بیرونی */
export default function SalesChart({
  data,
  target
}: {
  data: { label: string; value: number; friday?: boolean; closed?: boolean }[];
  /** خط هدف: میانگین هفتهٔ گذشته (یا ماه گذشته) — محاسبه روی سرور؛ null یعنی پنهان */
  target?: { value: number; label: string } | null;
}) {
  const max = Math.max(...data.map((d) => d.value), target?.value ?? 0, 1);
  const width = 720;
  const height = 200;
  const gap = 6;
  const barWidth = data.length ? (width - gap * (data.length - 1)) / data.length : 0;
  const fa = (n: number) => n.toLocaleString("fa-IR", { useGrouping: false });

  const targetValue = target && target.value > 0 ? target.value : null;
  const targetY = targetValue ? height - (targetValue / max) * (height - 12) : null;
  const hasMarkers = data.some((d) => d.friday || d.closed);

  return (
    <figure className="rounded-2xl border border-tart-charcoal/6 bg-white p-5 shadow-[0_4px_24px_rgba(26,26,26,.05)]">
      <figcaption className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-extrabold">فروش ۳۰ روز اخیر (تومان)</h2>
        <span className="text-[11px] text-tart-muted">بدون سفارش‌های لغوشده</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${width} ${height + 34}`}
        className="w-full"
        role="img"
        aria-label="نمودار فروش ۳۰ روز اخیر با خط هدف و نشان روزهای تعطیل"
      >
        <line x1="0" y1={height} x2={width} y2={height} style={{ stroke: "var(--admin-chart-grid)" }} strokeWidth="1" />
        {targetValue && targetY !== null && (
          <>
            <line
              x1="0"
              y1={targetY}
              x2={width}
              y2={targetY}
              style={{ stroke: "var(--admin-chart-target)" }}
              strokeWidth="1.5"
              strokeDasharray="7 5"
            />
            <text
              x={width}
              y={targetY < 24 ? targetY + 14 : targetY - 5}
              textAnchor="end"
              fontSize="10"
              fontWeight="700"
              style={{ fill: "var(--admin-chart-target-text)" }}
            >
              {`خط هدف: ${target?.label} — ${fa(targetValue)} تومان`}
            </text>
          </>
        )}
        {data.map((day, index) => {
          const h = day.value > 0 ? Math.max(3, (day.value / max) * (height - 12)) : 0;
          const x = index * (barWidth + gap);
          const markerFill = day.closed ? "var(--admin-chart-bar)" : day.friday ? "var(--admin-chart-target)" : null;
          const tooltip = `${day.label}: ${fa(day.value)} تومان${day.closed ? " · روز بدون تحویل" : day.friday ? " · جمعه" : ""}`;
          return (
            <g key={index}>
              <rect
                x={x}
                y={height - h}
                width={barWidth}
                height={h}
                rx="4"
                style={{ fill: day.value > 0 ? "var(--admin-chart-bar)" : "var(--admin-chart-bar-muted)" }}
                opacity={day.value > 0 ? 0.85 : 1}
              />
              {markerFill && (
                <circle cx={x + barWidth / 2} cy={height + 6} r="2.5" style={{ fill: markerFill }} opacity="0.9">
                  <title>{day.closed ? "روز بدون تحویل" : "جمعه"}</title>
                </circle>
              )}
              {index % 5 === 0 && (
                <text x={x + barWidth / 2} y={height + 16} textAnchor="middle" fontSize="9" style={{ fill: "var(--admin-chart-axis)" }}>
                  {day.label}
                </text>
              )}
              {day.value > 0 && barWidth > 16 && <title>{tooltip}</title>}
            </g>
          );
        })}
        <text x="0" y={height + 30} fontSize="9" style={{ fill: "var(--admin-chart-axis)" }}>
          {data[0]?.label}
        </text>
        <text x={width} y={height + 30} fontSize="9" style={{ fill: "var(--admin-chart-axis)" }} textAnchor="end">
          {data[data.length - 1]?.label}
        </text>
      </svg>
      {(hasMarkers || targetValue) && (
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-tart-muted">
          {hasMarkers && (
            <span className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "var(--admin-chart-target)" }} />
                جمعه
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-1.5 w-1.5 rounded-full" style={{ backgroundColor: "var(--admin-chart-bar)" }} />
                روز بدون تحویل
              </span>
            </span>
          )}
          {targetValue && (
            <span className="flex items-center gap-1.5">
              <span
                className="inline-block h-0 w-4 border-t border-dashed"
                style={{ borderColor: "var(--admin-chart-target)", borderWidth: "1.5px" }}
              />
              {`خط هدف: ${target?.label} (${fa(targetValue)} تومان)`}
            </span>
          )}
        </div>
      )}
      {data.every((d) => d.value === 0) && (
        <p className="mt-2 text-center text-xs text-tart-muted">هنوز سفارشی در این بازه ثبت نشده است.</p>
      )}
    </figure>
  );
}
