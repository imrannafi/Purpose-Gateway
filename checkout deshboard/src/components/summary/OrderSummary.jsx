import { useEffect } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";
import { money } from "../../lib/format.js";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber.js";
import SummaryHero from "./SummaryHero.jsx";
import OrderItems from "./OrderItems.jsx";
import CouponForm from "./CouponForm.jsx";

function Features() {
  return (
    <ul className="features">
      <li>
        <svg className="features__icon features__icon--outline"><use href="#i-shield-o" /></svg>
        <div><strong>100% Secure Payment</strong><span>Your data is protected with industry-standard encryption.</span></div>
      </li>
      <li>
        <svg className="features__icon"><use href="#i-bolt" /></svg>
        <div><strong>Instant Confirmation</strong><span>Get your order confirmation in seconds.</span></div>
      </li>
      <li>
        <svg className="features__icon features__icon--outline"><use href="#i-headset" /></svg>
        <div><strong>24/7 Support</strong><span>We&apos;re here to help anytime.</span></div>
      </li>
    </ul>
  );
}

export default function OrderSummary() {
  const { order, openDetails } = useCheckout();
  const [totalRef, animateTotal, setTotal] = useAnimatedNumber();

  useEffect(() => { setTotal(0); }, [setTotal]);
  useEffect(() => {
    if (order) animateTotal(order.total_minor, { duration: 700 });
  }, [order?.total_minor]); // eslint-disable-line react-hooks/exhaustive-deps

  const discount = order?.discount_minor || 0;

  return (
    <aside className="card summary" aria-labelledby="summaryTitle">
      <SummaryHero />

      <div className="summary__body">
        <OrderItems items={order?.items} />

        <dl className="breakdown">
          <div className="breakdown__row">
            <dt><svg><use href="#i-gift" /></svg>Subtotal</dt>
            <dd id="subtotal">{money(order?.subtotal_minor)}</dd>
          </div>
          <div className="breakdown__row">
            <dt><svg><use href="#i-discount" /></svg>Discount</dt>
            <dd id="discount" className={discount > 0 ? "is-discount" : undefined}>{"- " + money(discount)}</dd>
          </div>
          <div className="breakdown__row">
            <dt><svg><use href="#i-truck" /></svg>Delivery Charge</dt>
            <dd id="delivery">{money(order?.delivery_charge_minor)}</dd>
          </div>
        </dl>

        <CouponForm />

        <div className="total">
          <span className="total__label"><span className="total__icon"><svg><use href="#i-tag" /></svg></span>Total Amount</span>
          <strong className="total__value" id="total" ref={totalRef}></strong>
        </div>

        <button className="promo" type="button" onClick={() => openDetails("group")}>
          <span className="promo__icon"><svg><use href="#i-users" /></svg></span>
          <span className="promo__text">
            <strong>Group Payment <em className="badge badge--new">New</em></strong>
            <span>Pay together with your friends or group</span>
          </span>
          <svg className="promo__chev"><use href="#i-chevron-right" /></svg>
        </button>

        <Features />
      </div>
      <svg className="summary__foot-wave" viewBox="0 0 300 90" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 90C90 85 170 60 230 30 260 15 285 5 300 0V90Z" fill="#2c66ff" opacity=".25" />
        <path d="M40 90c90-6 160-30 210-62 20-12 38-20 50-24v86Z" fill="#1d4ff5" opacity=".85" />
      </svg>
    </aside>
  );
}
