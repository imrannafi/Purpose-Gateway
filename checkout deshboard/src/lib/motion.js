export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const finePointer = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Remove → reflow → re-add a class so its CSS animation plays again. */
export const replayClass = (el, cls) => {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
};
