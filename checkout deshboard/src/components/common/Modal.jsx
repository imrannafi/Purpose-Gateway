import { createPortal } from "react-dom";
import { cx } from "../../lib/format.js";

/**
 * Dialog shell driven by a useModal() controller. Portaled to <body> (like the
 * original markup) so fixed positioning is never affected by animated ancestors.
 */
export default function Modal({ controller, id, className, labelledBy, children }) {
  return createPortal(
    <div
      ref={controller.ref}
      className={cx("modal", className, controller.phase === "closing" && "is-closing")}
      id={id}
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      hidden={controller.phase === "closed"}
    >
      <div className="modal__backdrop"></div>
      {children}
    </div>,
    document.body
  );
}
