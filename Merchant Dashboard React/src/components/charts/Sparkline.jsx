import { useMemo, useRef } from "react";
import { monotonePath, nextChartId } from "../../lib/charts.js";

const W = 160, H = 60, PAD = 4;

/** Small filled trend line used in the KPI cards. */
export default function Sparkline({ values, color, className }) {
  const idRef = useRef(null);
  if (!idRef.current) idRef.current = nextChartId("sg");
  const id = idRef.current;

  const line = useMemo(() => {
    const min = Math.min(...values), max = Math.max(...values);
    const pts = values.map((v, i) => [
      (i / (values.length - 1)) * W,
      PAD + (1 - (v - min) / (max - min || 1)) * (H - PAD * 2 - 6) + 6,
    ]);
    return monotonePath(pts);
  }, [values]);

  return (
    <svg className={className} aria-hidden="true" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line}L${W},${H}L0,${H}Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
