import { useCallback, useEffect, useRef, useState } from "react";
import { reducedMotion } from "../lib/motion.js";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Modal controller: open/close with the closing animation, Escape to close,
 * focus trap, body scroll lock and focus restore.
 * open({ onClose(reason), initialFocus: ref }) / close(reason)
 */
export function useModal() {
  const ref = useRef(null);
  const [phase, setPhase] = useState("closed"); // closed | open | closing
  const phaseRef = useRef("closed");
  const opts = useRef({});
  const lastFocus = useRef(null);
  const keysRef = useRef(null);

  const close = useCallback((reason) => {
    if (phaseRef.current !== "open") return;
    document.removeEventListener("keydown", keysRef.current);
    phaseRef.current = "closing";
    setPhase("closing");
    const done = () => {
      phaseRef.current = "closed";
      setPhase("closed");
      document.body.classList.remove("has-modal");
      lastFocus.current?.focus?.({ preventScroll: true });
      opts.current.onClose?.(reason);
    };
    reducedMotion() ? done() : setTimeout(done, 220);
  }, []);

  const open = useCallback((o = {}) => {
    opts.current = o;
    lastFocus.current = document.activeElement;
    phaseRef.current = "open";
    setPhase("open");
    document.body.classList.add("has-modal");
    keysRef.current = (e) => {
      const modal = ref.current;
      if (!modal) return;
      if (e.key === "Escape") { e.preventDefault(); close("escape"); }
      if (e.key === "Tab") {
        const f = Array.from(modal.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener("keydown", keysRef.current);
  }, [close]);

  // Initial focus once the modal is visible.
  useEffect(() => {
    if (phase !== "open") return;
    const id = requestAnimationFrame(() =>
      (opts.current.initialFocus?.current || ref.current?.querySelector(FOCUSABLE))?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, [phase]);

  useEffect(() => () => document.removeEventListener("keydown", keysRef.current), []);

  return { ref, phase, open, close };
}
