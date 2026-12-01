import { useEffect, useLayoutEffect, useRef } from "react";
import Icon from "../ui/Icon.jsx";
import { usePopover } from "../../context/PopoverContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { useActions } from "../../context/ActionsContext.jsx";

export const ROW_MENU_KEY = "row-menu";

/**
 * Single floating ⋯ menu shared by every transaction row. The trigger button
 * carries `data-row` (public id) and `data-status`; the menu reads them when it opens.
 */
export default function RowMenu() {
  const { open, trigger, close, panelRef } = usePopover(ROW_MENU_KEY);
  const { copyText } = useToast();
  const { showTransaction, openRefund } = useActions();
  const menuRef = useRef(null);
  const ctx = trigger ? { id: trigger.dataset.row, status: trigger.dataset.status } : null;
  const ctxRef = useRef(null);
  if (ctx) ctxRef.current = ctx;
  const refundable = ctx ? ["success", "partially_refunded"].includes(ctx.status) : false;

  const setRefs = (el) => { menuRef.current = el; panelRef(el); };

  // Position next to the trigger, flipping above when there's no room below.
  useLayoutEffect(() => {
    if (!open || !trigger) return;
    const menu = menuRef.current;
    const r = trigger.getBoundingClientRect();
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    const left = r.right - mw;
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = r.top - mh - 6;
    menu.style.left = Math.max(8, left) + "px";
    menu.style.top = Math.max(8, top) + "px";
  }, [open, trigger]);

  // Scrolling the page closes the floating menu.
  useEffect(() => {
    if (!open) return undefined;
    const onScroll = () => close();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [open, close]);

  const run = (action) => {
    const current = ctxRef.current;
    if (!current) return;
    close();
    if (action === "copy") copyText(current.id, `Copied ${current.id}`);
    if (action === "view") showTransaction(current.id);
    if (action === "refund") openRefund(current.id);
  };

  return (
    <div className="menu menu--floating" id="rowMenu" role="menu" hidden={!open} ref={setRefs}>
      <button className="menu__item" role="menuitem" onClick={() => run("view")}><Icon id="i-eye" />View details</button>
      <button className="menu__item" role="menuitem" onClick={() => run("copy")}><Icon id="i-copy" />Copy transaction ID</button>
      <button className="menu__item" role="menuitem" aria-disabled={refundable ? "false" : "true"} onClick={() => run("refund")}><Icon id="i-payout" />Issue refund</button>
    </div>
  );
}
