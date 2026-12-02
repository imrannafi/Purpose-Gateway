import { useLayoutEffect, useRef } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";
import View from "../common/View.jsx";
import TrustList from "../common/TrustList.jsx";

const REASON_LABEL = { integration_pending: "Integration pending", not_supported: "Not available", disabled: "Unavailable" };

function MethodTile({ method, index, icon, iconClass, title, desc, chips, badge, marked, info, onChoose }) {
  const on = marked === method;
  const available = !!info?.available;
  return (
    <button
      className={"method" + (on ? " is-selected" : "") + (available ? "" : " is-unavailable")}
      type="button"
      role="radio"
      aria-checked={on}
      aria-disabled={!available}
      disabled={!available}
      data-method={method}
      style={{ "--i": index }}
      onClick={() => onChoose(method)}
      title={available ? undefined : "This payment method is not available yet"}
    >
      {available && badge}
      <span className={"method__icon " + iconClass}><svg><use href={"#" + icon} /></svg></span>
      <span className="method__text">
        <strong>{title}</strong>
        <small>{desc}</small>
        <span className="method__chips">
          {available ? chips : <i className="chip-pending">{REASON_LABEL[info?.reason] ?? "Unavailable"}</i>}
        </span>
      </span>
      <span className="method__go"><svg><use href="#i-arrow-right" /></svg></span>
      <span className="method__check"><svg><use href="#i-check" /></svg></span>
    </button>
  );
}

/** Step 1: choose a payment method. Only methods with a live provider integration can be chosen. */
export default function MethodsView() {
  const { view, marked, chooseMethod, methodInfo, methods, titleFocusSeq, cancelPayment, busy } = useCheckout();
  const titleRef = useRef(null);
  const listRef = useRef(null);

  useLayoutEffect(() => {
    if (titleFocusSeq) titleRef.current.focus({ preventScroll: true });
  }, [titleFocusSeq]);

  const onKeyDown = (e) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!keys[e.key]) return;
    e.preventDefault();
    const list = Array.from(listRef.current.querySelectorAll(".method:not([disabled])"));
    if (!list.length) return;
    const i = Math.max(0, list.indexOf(document.activeElement));
    list[(i + keys[e.key] + list.length) % list.length].focus();
  };

  const mobile = methodInfo("mobile");
  const mobileCount = mobile?.providers?.length ?? 0;
  const noneAvailable = methods.length > 0 && methods.every((m) => !m.available);

  return (
    <View active={view.name === "methods"} dir={view.dir} className="view" data-view="methods" id="viewMethods">
      <div className="pay__head">
        <span className="pay__head-icon"><svg><use href="#i-card" /></svg></span>
        <div>
          <h2 id="payTitle" tabIndex={-1} ref={titleRef}>Choose Your Payment Method</h2>
          <p>Select a secure and convenient payment option</p>
        </div>
        <span className="ssl"><svg><use href="#i-shield" /></svg>SSL Encrypted</span>
      </div>

      {noneAvailable && (
        <div className="notice notice--warn notice--inline" role="status">
          <span className="notice__icon"><svg><use href="#i-alert" /></svg></span>
          <div className="notice__body">
            <strong>Payment methods are not connected yet</strong>
            <p>Purpose Gateway is still completing its integrations with payment providers, so this payment can&apos;t be completed right now. No money will be taken.</p>
          </div>
        </div>
      )}

      <div className="methods" role="radiogroup" aria-label="Payment method" id="methods" ref={listRef} onKeyDown={onKeyDown}>
        <MethodTile
          method="card" index={0} icon="i-card" iconClass="method__icon--card" marked={marked} onChoose={() => chooseMethod("card")}
          info={methodInfo("card")} title="Card Payment" desc="Visa, Mastercard & American Express"
          chips={<><i className="chip-visa">VISA</i><i className="chip-mc"><b></b><b></b></i><i className="chip-amex">AMEX</i></>}
        />
        <MethodTile
          method="mobile" index={1} icon="i-phone" iconClass="method__icon--mobile" marked={marked} onChoose={() => chooseMethod("mobile")}
          info={mobile} title="Mobile Banking" desc="bKash, Nagad, Rocket & more"
          chips={<i className="chip-count" id="mfsMethodCount">{`${mobileCount} providers`}</i>}
        />
        <MethodTile
          method="wallet" index={2} icon="i-wallet" iconClass="method__icon--wallet" marked={marked} onChoose={() => chooseMethod("wallet")}
          info={methodInfo("wallet")} title="Wallet" desc="Pay from your Purpose Wallet balance" chips={null}
        />
        <MethodTile
          method="group" index={3} icon="i-users" iconClass="method__icon--group" marked={marked} onChoose={() => chooseMethod("group")}
          info={methodInfo("group")} title="Group Payment" desc="Collect from friends on any mobile banking"
          badge={<em className="badge badge--popular">Popular</em>} chips={null}
        />
      </div>

      <TrustList />
      <button type="button" className="link-btn link-btn--danger cancel-link" onClick={cancelPayment} disabled={busy}>
        <svg><use href="#i-x" /></svg>Cancel payment and return to merchant
      </button>
    </View>
  );
}
