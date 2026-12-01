import { useCallback, useEffect, useRef } from "react";
import { money } from "../lib/format.js";
import { reducedMotion } from "../lib/motion.js";

/**
 * Animated number counter written straight to the element's text (no React
 * re-render per frame). Returns [ref, animate(to, opts), set(to)].
 */
export function useAnimatedNumber(format = money) {
  const ref = useRef(null);
  const value = useRef(0);
  const raf = useRef(0);

  const set = useCallback((to) => {
    cancelAnimationFrame(raf.current);
    value.current = to;
    if (ref.current) ref.current.textContent = format(to);
  }, [format]);

  const animate = useCallback((to, { from, duration = 900 } = {}) => {
    const el = ref.current;
    if (!el) return;
    const start = from ?? value.current;
    value.current = to;
    cancelAnimationFrame(raf.current);
    if (reducedMotion() || start === to) { el.textContent = format(to); return; }
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      el.textContent = format(Math.round(start + (to - start) * e));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  }, [format]);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return [ref, animate, set];
}
