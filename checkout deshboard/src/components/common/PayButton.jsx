import { forwardRef, useRef } from "react";
import { cx } from "../../lib/format.js";
import { useReplay } from "../../hooks/useReplay.js";

/**
 * Primary pay button: lock icon, label, arrow and spinner.
 * `loading` swaps the label for `loadingLabel`; bump `shake` to play the shake animation.
 */
const PayButton = forwardRef(function PayButton(
  { className, icon = "i-lock-solid", label, loading = false, loadingLabel, shake = 0, type = "button", ...rest },
  forwarded
) {
  const own = useRef(null);
  const ref = forwarded || own;
  const shakeCls = useReplay(ref, "shake", shake);
  return (
    <button
      ref={ref}
      type={type}
      className={cx("pay-btn", className, loading && "is-loading", shakeCls)}
      aria-busy={loading ? "true" : undefined}
      {...rest}
    >
      {icon && <svg className="pay-btn__lock"><use href={"#" + icon} /></svg>}
      <span className="pay-btn__label">{loading && loadingLabel ? loadingLabel : label}</span>
      <svg className="pay-btn__arrow"><use href="#i-arrow-right" /></svg>
      <span className="pay-btn__spinner" aria-hidden="true"></span>
    </button>
  );
});

export default PayButton;
