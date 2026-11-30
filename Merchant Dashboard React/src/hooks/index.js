import { useCallback, useEffect, useRef, useState } from "react";
import { reduceMotion } from "../lib/format.js";
import { usePopoverManager } from "../context/PopoverContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { useRoute } from "../context/RouteContext.jsx";

/** Navigate to a section: closes any popover / dialog first (the old `[data-nav]` handler). */
export function useNav() {
  const { close } = usePopoverManager();
  const { isOpen, closeModal } = useModal();
  const { navigateTo } = useRoute();
  return useCallback((name, e) => {
    if (e) e.preventDefault();
    close();
    if (isOpen()) closeModal();
    navigateTo(name);
  }, [close, isOpen, closeModal, navigateTo]);
}

/** Always-current reference to a value (for timers and listeners). */
export function useLatest(value) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

/** Returns a debounced version of `fn` (latest fn is always used). */
export function useDebouncedCallback(fn, ms) {
  const fnRef = useLatest(fn);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  return useCallback((...args) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => fnRef.current(...args), ms);
  }, [ms, fnRef]);
}

/**
 * Count-up animation from 0 to `target` (ease-out cubic), restarted whenever
 * `runKey` changes. Respects prefers-reduced-motion.
 */
export function useCountUp(target, runKey, ms = 700) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (target == null) return undefined;
    if (reduceMotion) { setValue(target); return undefined; }
    const t0 = performance.now();
    let raf;
    setValue(0);
    const step = (t) => {
      const p = Math.max(0, Math.min(1, (t - t0) / ms));
      const e = 1 - Math.pow(1 - p, 3);
      setValue(target * e);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const fallback = setTimeout(() => { cancelAnimationFrame(raf); setValue(target); }, ms + 150); // in case rAF is throttled (background tab)
    return () => { cancelAnimationFrame(raf); clearTimeout(fallback); };
  }, [target, runKey, ms]);
  return value;
}

/**
 * While `active`, call `fn` every `ms` (skipped when the tab is hidden) and
 * when the tab becomes visible again. `restartKey` restarts the interval.
 */
export function usePolling(active, fn, ms, restartKey) {
  const fnRef = useLatest(fn);
  useEffect(() => {
    if (!active) return undefined;
    const id = setInterval(() => { if (!document.hidden) fnRef.current(); }, ms);
    const onVisible = () => { if (!document.hidden) fnRef.current(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, ms, restartKey, fnRef]);
}

/** Run `load` whenever the view becomes active or the route is re-entered (and the session is ready). */
export function useViewLoader(active, load, ready = true) {
  const { tick } = useRoute();
  const loadRef = useLatest(load);
  useEffect(() => {
    if (active && ready) loadRef.current();
  }, [active, tick, ready, loadRef]);
}
