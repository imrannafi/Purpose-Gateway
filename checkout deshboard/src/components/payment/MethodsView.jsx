import { useLayoutEffect, useRef } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";
import { money } from "../../lib/format.js";
import View from "../common/View.jsx";
import TrustList from "../common/TrustList.jsx";

function MethodTile({ method, index, icon, iconClass, title, desc, chips, badge, marked, onChoose }) {
  const on = marked === method;
  return (
    <button
      className={"method" + (on ? " is-selected" : "")}
      type="button"
      role="radio"
      aria-checked={on}
      data-method={method}
      style={{ "--i": index }}
      onClick={() => onChoose(method)}
    >
      {badge}
      <span className={"method__icon " + iconClass}><svg><use href={"#" + icon} /></svg></span>
      <span className="method__text">
        <strong>{title}</strong>
        <small>{desc}</small>
        <span className="method__chips">{chips}</span>
      </span>
      <span className="method__go"><svg><use href="#i-arrow-right" /></svg></span>
      <span className="method__check"><svg><use href="#i-check" /></svg></span>
    </button>
  );
}

/** Step 1: choose a payment method. */
export default function MethodsView() {
  const { view, marked, chooseMethod, providers, loaded, wallet, order, titleFocusSeq } = useCheckout();
  const titleRef = useRef(null);
  const listRef = useRef(null);

  useLayoutEffect(() => {
    if (titleFocusSeq) titleRef.current.focus({ preventScroll: true });
  }, [titleFocusSeq]);

  // Arrow keys move focus; Enter/Space choose (choosing advances to step 2).
  const onKeyDown = (e) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!keys[e.key]) return;
    e.preventDefault();
    const list = Array.from(listRef.current.querySelectorAll(".method"));
    const i = Math.max(0, list.indexOf(document.activeElement));
    list[(i + keys[e.key] + list.length) % list.length].focus();
  };

  const walletBalance = wallet && order ? `Balance ${money(wallet.balance_minor)}` : "Balance —";
  const providerCount = loaded ? `${providers.length} providers` : "11 providers";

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

      <div className="methods" role="radiogroup" aria-label="Payment method" id="methods" ref={listRef} onKeyDown={onKeyDown}>
        <MethodTile
          method="card" index={0} icon="i-card" iconClass="method__icon--card" marked={marked} onChoose={chooseMethod}
          title="Card Payment" desc="Visa, Mastercard & American Express"
          chips={<><i className="chip-visa">VISA</i><i className="chip-mc"><b></b><b></b></i><i className="chip-amex">AMEX</i></>}
        />
        <MethodTile
          method="mobile" index={1} icon="i-phone" iconClass="method__icon--mobile" marked={marked} onChoose={chooseMethod}
          title="Mobile Banking" desc="bKash, Nagad, Rocket & more"
          chips={<i className="chip-count" id="mfsMethodCount">{providerCount}</i>}
        />
        <MethodTile
          method="wallet" index={2} icon="i-wallet" iconClass="method__icon--wallet" marked={marked} onChoose={chooseMethod}
          title="Wallet" desc="Pay from your Purpose Wallet balance"
          chips={<i className="chip-count" id="walletMethodBalance">{walletBalance}</i>}
        />
        <MethodTile
          method="group" index={3} icon="i-users" iconClass="method__icon--group" marked={marked} onChoose={chooseMethod}
          title="Group Payment" desc="Collect from friends on any mobile banking"
          badge={<em className="badge badge--popular">Popular</em>}
          chips={<i className="chip-count">Split &amp; track</i>}
        />
      </div>

      <TrustList />
    </View>
  );
}
