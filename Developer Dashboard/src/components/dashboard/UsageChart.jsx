import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useElementSize } from "../../hooks/useElementSize";
import { fmtCompact, fmtDay } from "../../lib/format";

const PAD = { l: 44, r: 14, t: 14, b: 28 };

function niceStep(raw) {
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const s of [1, 2, 2.5, 5, 10]) if (s * mag >= raw) return s * mag;
  return 10 * mag;
}

function smoothPath(pts) {
  if (pts.length < 2) return "";
  let d = "M" + pts[0][0] + "," + pts[0][1];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += "C" + c1x.toFixed(1) + "," + c1y.toFixed(1) + " " + c2x.toFixed(1) + "," + c2y.toFixed(1) + " " + p2[0].toFixed(1) + "," + p2[1].toFixed(1);
  }
  return d;
}

/** Smooth line chart of daily requests. Hover/touch inspects a day; leaving snaps back to the peak. */
export default function UsageChart({ rows, loading }) {
  const ref = useRef(null);
  const tipRef = useRef(null);
  const { width: w, height: h } = useElementSize(ref);
  const [hover, setHover] = useState(null); // index under the pointer, or null for the peak

  const geom = useMemo(() => {
    if (!rows.length || !w) return null;
    const iw = w - PAD.l - PAD.r, ih = h - PAD.t - PAD.b;
    const vals = rows.map((r) => r.total_requests);
    const step = niceStep(Math.max(...vals) / 3);
    const yMax = step * 3;
    const n = rows.length;
    const pts = vals.map((v, i) => [PAD.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1)), PAD.t + ih - (v / yMax) * ih]);
    const line = smoothPath(pts);
    const area = line + "L" + pts[n - 1][0] + "," + (PAD.t + ih) + "L" + pts[0][0] + "," + (PAD.t + ih) + "Z";
    const grid = [0, 1, 2, 3].map((g) => ({ y: PAD.t + ih - (g / 3) * ih, label: fmtCompact(step * g).replace(/^0$/, "0M") }));
    const labelCount = Math.min(5, n);
    const xLabels = Array.from({ length: labelCount }, (_, k) => {
      const idx = Math.round((k * (n - 1)) / (labelCount - 1));
      return { x: pts[idx][0], anchor: k === 0 ? "start" : k === labelCount - 1 ? "end" : "middle", label: fmtDay(rows[idx].usage_date) };
    });
    return { iw, ih, n, pts, line, area, grid, xLabels, maxIdx: vals.indexOf(Math.max(...vals)) };
  }, [rows, w, h]);

  // New data resets the inspected point.
  useLayoutEffect(() => setHover(null), [rows]);

  const isDefault = hover == null;
  const idx = geom ? (isDefault || hover >= geom.n ? geom.maxIdx : hover) : 0;
  const point = geom ? geom.pts[idx] : null;

  // Keep the tooltip inside the chart once its width is known.
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip || !point) return;
    const half = tip.offsetWidth / 2;
    tip.style.left = Math.max(half, Math.min(w - half, point[0])) + "px";
    tip.style.top = point[1] + "px";
  });

  const onMove = (e) => {
    const rect = ref.current.getBoundingClientRect();
    const i = Math.round(((e.clientX - rect.left - PAD.l) / geom.iw) * (geom.n - 1));
    setHover(Math.max(0, Math.min(geom.n - 1, i)));
  };

  return (
    <div className="chart" id="usageChart" ref={ref} role="img" aria-label="Daily API requests line chart" style={loading ? { opacity: ".5" } : undefined}>
      {geom && (
        <>
          <svg viewBox={"0 0 " + w + " " + h} width={w} height={h} aria-hidden="true">
            <defs>
              <linearGradient id="usageFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#3b5bfd" stopOpacity=".22" />
                <stop offset="1" stopColor="#3b5bfd" stopOpacity="0" />
              </linearGradient>
            </defs>
            {geom.grid.map((g) => <line key={g.y} className="chart__grid" x1={PAD.l} x2={w - PAD.r} y1={g.y} y2={g.y} />)}
            <line className="chart__grid" x1={PAD.l} x2={PAD.l} y1={PAD.t} y2={PAD.t + geom.ih} style={{ stroke: "#dfe3f1" }} />
            {geom.grid.map((g) => <text key={"y" + g.y} className="chart__axis" x={PAD.l - 12} y={g.y + 4} textAnchor="end">{g.label}</text>)}
            {geom.xLabels.map((l, k) => <text key={"x" + k} className="chart__axis" x={l.x} y={h - 6} textAnchor={l.anchor}>{l.label}</text>)}
            <path d={geom.area} fill="url(#usageFill)" />
            <path className="chart__line" d={geom.line} />
            <line className="chart__guide" id="chartGuide" x1={point[0]} x2={point[0]} y1={PAD.t} y2={PAD.t + geom.ih} />
            <circle className="chart__dot" id="chartDot" r="6" cx={point[0]} cy={point[1]} />
            <rect id="chartHit" x={PAD.l} y="0" width={geom.iw} height={h} fill="transparent" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} />
          </svg>
          <div className="chart__tip" id="chartTip" ref={tipRef}>
            {fmtCompact(rows[idx].total_requests)}
            {!isDefault && <small>{fmtDay(rows[idx].usage_date)}</small>}
          </div>
        </>
      )}
    </div>
  );
}
