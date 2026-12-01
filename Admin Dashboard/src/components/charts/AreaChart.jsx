import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

/** Smooth path through points (Catmull-Rom → cubic Bézier) */
function smoothPath(pts, tension = 0.18) {
  if (!pts.length) return '';
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) * tension, c1y = p1[1] + (p2[1] - p0[1]) * tension;
    const c2x = p2[0] - (p3[0] - p1[0]) * tension, c2y = p2[1] - (p3[1] - p1[1]) * tension;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
  }
  return d;
}

const defaultFormat = (v) => (v / 1000).toFixed(1).replace(/\.0$/, '') + 'k';

/**
 * Multi-series area chart with hover tooltip (dependency-free SVG).
 * series: [{ key, name, color, fill, fillOpacity, width, axis: 'right'? }]
 * data:   [{ label, [key]: number }]
 */
export default function AreaChart({ data, series, options = {}, className = 'chart', id, ariaLabel }) {
  const containerRef = useRef(null);
  const svgRef = useRef(null);
  const tipRef = useRef(null);
  const uid = useId().replace(/:/g, '');
  const [size, setSize] = useState({ width: 260, height: 200 });
  const [hover, setHover] = useState(null); // { index, detail }

  // Re-measure on resize (also fires when a hidden dashboard becomes visible again).
  useEffect(() => {
    const container = containerRef.current;
    let raf;
    const measure = () => setSize({ width: Math.max(container.clientWidth, 260), height: container.clientHeight || 200 });
    measure();
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); });
    ro.observe(container);
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  }, []);

  useEffect(() => { setHover(null); }, [data]);

  const fmt = options.format || defaultFormat;
  const yMax = options.yMax || 100000;
  const yTicks = options.yTicks || [0, 25000, 50000, 75000, 100000];
  const rightYMax = options.rightYMax || yMax;
  const rightYTicks = options.rightYTicks || yTicks;
  const hasRightAxis = series.some((s) => s.axis === 'right');

  const W = size.width, H = size.height;
  const m = { t: 10, r: hasRightAxis ? 42 : 14, b: 26, l: 40 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const n = data.length;
  const x = (i) => m.l + (i / (n - 1)) * iw;
  const y = (v, max = yMax) => m.t + ih - (Math.min(v, max) / max) * ih;

  // vertical grid + x labels (about 5 labels max, always include ends)
  const want = W < 420 ? 3 : 5;
  const idx = new Set([0, n - 1]);
  for (let k = 1; k < want - 1; k++) idx.add(Math.round((k * (n - 1)) / (want - 1)));
  const xIndices = [...idx].sort((a, b) => a - b);

  const primary = series[0];
  const primaryMax = primary.axis === 'right' ? rightYMax : yMax;
  const active = hover && data[hover.index] ? hover : null;
  const point = active ? { px: x(active.index), py: y(data[active.index][primary.key], primaryMax), d: data[active.index] } : null;

  // keep tooltip within the card
  useLayoutEffect(() => {
    const tip = tipRef.current;
    if (!tip || !point) return;
    const half = tip.offsetWidth / 2;
    tip.style.left = Math.min(Math.max(point.px, half), W - half) + 'px';
    tip.style.top = point.py + 'px';
  });

  const nearest = (clientX) => {
    const r = svgRef.current.getBoundingClientRect();
    const rel = ((clientX - r.left) / r.width) * W;
    return Math.max(0, Math.min(n - 1, Math.round(((rel - m.l) / iw) * (n - 1))));
  };
  const show = (event) => setHover({ index: nearest(event.clientX), detail: true });

  return (
    <div className={className} id={id} role="img" aria-label={ariaLabel} ref={containerRef}>
      {n > 1 && (
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width={W} height={H} onPointerMove={show} onPointerDown={show} onPointerLeave={() => setHover(null)}>
          <defs>
            {series.filter((s) => s.fill).map((s) => (
              <linearGradient key={s.key} id={`ag-${uid}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={s.color} stopOpacity={s.fillOpacity || 0.22} />
                <stop offset="1" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            ))}
          </defs>
          <g className="grid">
            {yTicks.map((t) => <line key={`y${t}`} x1={m.l} x2={W - m.r} y1={y(t)} y2={y(t)} />)}
            {hasRightAxis && <line x1={W - m.r} x2={W - m.r} y1={m.t} y2={m.t + ih} />}
            {xIndices.map((i) => <line key={`x${i}`} x1={x(i)} x2={x(i)} y1={m.t} y2={m.t + ih} />)}
          </g>
          <g className="axis">
            {yTicks.map((t) => <text key={`y${t}`} x={m.l - 10} y={y(t) + 4} textAnchor="end">{t === 0 ? '0k' : fmt(t)}</text>)}
            {hasRightAxis && rightYTicks.map((t) => (
              <text key={`r${t}`} x={W - m.r + 8} y={y(t, rightYMax) + 4} textAnchor="start">{t === 0 ? '0' : fmt(t)}</text>
            ))}
            {xIndices.map((i) => (
              <text key={`x${i}`} x={x(i)} y={H - 6} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>{data[i].label}</text>
            ))}
          </g>
          {series.slice().reverse().map((s) => {
            const seriesMax = s.axis === 'right' ? rightYMax : yMax;
            const line = smoothPath(data.map((d, i) => [x(i), y(d[s.key], seriesMax)]));
            return (
              <Fragment key={s.key}>
                {s.fill && <path d={`${line} L${x(n - 1)},${m.t + ih} L${x(0)},${m.t + ih} Z`} fill={`url(#ag-${uid}-${s.key})`} />}
                <path d={line} fill="none" stroke={s.color} strokeWidth={s.width || 2.2} strokeLinecap="round" />
              </Fragment>
            );
          })}
          <line className="hover-line" x1={point?.px ?? 0} x2={point?.px ?? 0} y1={m.t} y2={m.t + ih} opacity={point && active.detail ? 1 : 0} />
          <circle r="6" fill={primary.color} stroke="#fff" strokeWidth="3" cx={point?.px ?? 0} cy={point?.py ?? 0} opacity={point ? 1 : 0} />
        </svg>
      )}
      <div ref={tipRef} className={`chart-tip${active?.detail ? ' is-detail' : ''}`} hidden={!point}>
        {point && (
          <>
            {fmt(point.d[primary.key])}
            <div className="tip-detail">
              {point.d.label}<br />
              {series.map((s, i) => (
                <Fragment key={s.key}>{i > 0 && <br />}<b style={{ background: s.color }} />{s.name}: {fmt(point.d[s.key])}</Fragment>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
