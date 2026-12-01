import { useRef, useState } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";
import { money } from "../../lib/format.js";

export default function CouponForm() {
  const { api, order, setOrder, groupLocked } = useCheckout();
  const inputRef = useRef(null);
  const [msg, setMsg] = useState({ cls: "", text: "" });

  const onSubmit = async (e) => {
    e.preventDefault();
    const code = inputRef.current.value.trim();
    if (!code) { setMsg({ cls: "err", text: "Please enter a code." }); return; }
    setMsg({ cls: "", text: "Checking…" });
    try {
      const o = await api.applyCoupon(order.id, code);
      setOrder(o);
      setMsg({ cls: "ok", text: `${o.coupon_code} applied — you saved ${money(o.discount_minor)}.` });
    } catch (err) {
      setMsg({ cls: "err", text: err.message });
    }
  };

  return (
    <details className="coupon">
      <summary>Have a coupon code?</summary>
      <form className="coupon__form" id="couponForm" noValidate onSubmit={onSubmit}>
        <input ref={inputRef} type="text" id="couponInput" placeholder="Enter code (try PURPOSE10)" autoComplete="off" aria-label="Coupon code" disabled={groupLocked} />
        <button type="submit" disabled={groupLocked}>Apply</button>
      </form>
      <p className={"coupon__msg" + (msg.cls ? " " + msg.cls : "")} id="couponMsg" role="status">{msg.text}</p>
    </details>
  );
}
