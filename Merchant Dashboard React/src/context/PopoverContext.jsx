import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

/**
 * One popover (dropdown, menu, notification panel) is open at a time.
 * Clicking outside closes it, arrow keys move between `.menu__item`s and
 * Enter activates a focused <li> option. Escape is handled by the app shell
 * (modal → popover → drawer priority).
 */
const PopoverContext = createContext(null);

export function PopoverProvider({ children }) {
  const [pop, setPop] = useState(null); // { key, trigger }
  const popRef = useRef(null);
  popRef.current = pop;
  const panels = useRef(new Map());
  const panelRefs = useRef(new Map());

  const panelRef = useCallback((key) => {
    if (!panelRefs.current.has(key)) {
      panelRefs.current.set(key, (el) => { if (el) panels.current.set(key, el); else panels.current.delete(key); });
    }
    return panelRefs.current.get(key);
  }, []);

  const close = useCallback(() => setPop(null), []);
  const toggle = useCallback((key, trigger) => {
    setPop((cur) => (cur && cur.key === key ? null : { key, trigger }));
  }, []);

  // After opening: make the selected (or first) item programmatically focusable.
  useEffect(() => {
    if (!pop) return;
    const panel = panels.current.get(pop.key);
    const first = panel && panel.querySelector(".is-selected, .menu__item:not([aria-disabled='true'])");
    if (first) first.setAttribute("tabindex", "-1");
  }, [pop]);

  useEffect(() => {
    const onClick = (e) => {
      const seen = popRef.current;
      if (!seen) return;
      const panel = panels.current.get(seen.key);
      if ((panel && panel.contains(e.target)) || (seen.trigger && seen.trigger.contains(e.target))) return;
      // Only close the popover we inspected; a trigger clicked in this same event may already have opened another.
      setPop((cur) => (cur === seen ? null : cur));
    };
    const onKey = (e) => {
      const cur = popRef.current;
      if (!cur) return;
      const panel = panels.current.get(cur.key);
      if (!panel) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = [...panel.querySelectorAll(".menu__item:not([aria-disabled='true'])")];
        if (!items.length) return;
        e.preventDefault();
        items.forEach((i) => (i.tabIndex = -1));
        const idx = items.indexOf(document.activeElement);
        const next = items[(idx + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length];
        next.focus();
      }
      if (e.key === "Enter" && document.activeElement && document.activeElement.matches("li.menu__item")) {
        e.preventDefault();
        document.activeElement.click();
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  /** Close the open popover and return focus to its trigger (Escape). */
  const dismiss = useCallback(() => {
    const cur = popRef.current;
    if (!cur) return false;
    setPop(null);
    if (cur.trigger) cur.trigger.focus();
    return true;
  }, []);

  const value = useMemo(() => ({ pop, toggle, close, dismiss, panelRef }), [pop, toggle, close, dismiss, panelRef]);
  return <PopoverContext.Provider value={value}>{children}</PopoverContext.Provider>;
}

export const usePopoverManager = () => useContext(PopoverContext);

/** Hook for a trigger + panel pair identified by `key`. */
export function usePopover(key) {
  const { pop, toggle, close, panelRef } = useContext(PopoverContext);
  const triggerRef = useRef(null);
  return {
    open: Boolean(pop && pop.key === key),
    trigger: pop && pop.key === key ? pop.trigger : null,
    toggle: (triggerEl) => toggle(key, triggerEl || triggerRef.current),
    close,
    triggerRef,
    panelRef: panelRef(key),
  };
}
