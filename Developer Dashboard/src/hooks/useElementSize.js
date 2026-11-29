import { useLayoutEffect, useState } from "react";

/** Tracks an element's client width/height, throttled to one update per animation frame. */
export function useElementSize(ref) {
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => setSize((s) => (s.width === el.clientWidth && s.height === el.clientHeight ? s : { width: el.clientWidth, height: el.clientHeight }));
    measure();
    let raf;
    const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(measure); };
    if ("ResizeObserver" in window) {
      const ro = new ResizeObserver(schedule);
      ro.observe(el);
      return () => { cancelAnimationFrame(raf); ro.disconnect(); };
    }
    window.addEventListener("resize", schedule);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", schedule); };
  }, [ref]);

  return size;
}
