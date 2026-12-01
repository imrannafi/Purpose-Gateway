import { Fragment } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";
import { cx } from "../../lib/format.js";

const STEPS = [
  { n: 1, label: "Payment Method" },
  { n: 2, label: "Payment Details" },
  { n: 3, label: "Complete" },
];

export default function Stepper() {
  const { step, groupLocked, backToMethods } = useCheckout();

  return (
    <ol className={cx("stepper", step === 2 && !groupLocked && "can-go-back")} id="stepper" aria-label="Checkout progress">
      {STEPS.map(({ n, label }, i) => (
        <Fragment key={n}>
          {i > 0 && (
            <li className="stepper__line" aria-hidden="true"><span style={{ "--p": step > i ? 1 : 0 }}></span></li>
          )}
          <li
            className={cx("stepper__step", n === step && "is-active", (n < step || (step === 3 && n === 3)) && "is-done")}
            data-step={n}
            aria-current={n === step ? "step" : undefined}
          >
            {n === 1
              ? <button type="button" className="stepper__dot" aria-label="Step 1: Payment Method" onClick={() => { if (step === 2) backToMethods(); }}>1</button>
              : <span className="stepper__dot">{n}</span>}
            <span className="stepper__label">{label}</span>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
