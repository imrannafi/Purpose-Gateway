import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

/**
 * Small outlined button used across the views.
 *  - `confirm`: first click arms the button and shows this prompt; a second click within 4s runs onClick.
 *  - `busyLabel`: if onClick returns a promise, the button is disabled and shows this label until it settles.
 * Extra props (data-*, aria-*) are passed to the <button>.
 */
export default function ActionButton({
  icon, label, onClick, confirm, busyLabel,
  className = "", variant = "btn btn--sm btn--ghost", type = "button", ...rest
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const mounted = useRef(true);
  const timer = useRef(null);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; clearTimeout(timer.current); };
  }, []);

  const handleClick = (e) => {
    if (busy) return;
    if (confirm && !armed) {
      setArmed(true);
      timer.current = setTimeout(() => { if (mounted.current) setArmed(false); }, 4000);
      return;
    }
    clearTimeout(timer.current);
    const result = onClick ? onClick(e) : null;
    if (result && typeof result.then === "function" && busyLabel) {
      setBusy(true);
      const done = () => { if (mounted.current) { setBusy(false); setArmed(false); } };
      result.then(done, done);
    } else {
      setArmed(false);
    }
  };

  const text = busy ? busyLabel : armed ? confirm : label;
  return (
    <button type={type} className={variant + (className ? " " + className : "")} disabled={busy} data-armed={armed ? "1" : undefined} onClick={handleClick} {...rest}>
      {icon && <Icon id={icon} className="icon--sm" />}
      <span>{text}</span>
    </button>
  );
}
