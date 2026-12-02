import { useEffect } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";
import { money } from "../../lib/format.js";
import { useAnimatedNumber } from "../../hooks/useAnimatedNumber.js";
import SummaryHero from "./SummaryHero.jsx";
import OrderItems from "./OrderItems.jsx";

function Features() {
  return (
    <ul className="features">
      <li>
        <svg className="features__icon features__icon--outline"><use href="#i-shield-o" /></svg>
        <div><strong>100% Secure Payment</strong><span>Your data is protected with industry-standard encryption.</span></div>
      </li>
      <li>
        <svg className="features__icon"><use href="#i-bolt" /></svg>
        <div><strong>Verified with your provider</strong><span>Payments are confirmed directly with the payment provider.</span></div>
      </li>
      <li>
        <svg className="features__icon features__icon--outline"><use href="#i-headset" /></svg>
        <div><strong>24/7 Support</strong><span>We&apos;re here to help anytime.</span></div>
      </li>
    </ul>
  );
}

function MerchantChip({ merchant }) {
  if (!merchant) return null;
  let host = null;
  try { host = merchant.website_url ? new URL(merchant.website_url).host : null; } catch { /* ignore */ }
  const initials = merchant.name.replace(/[^A-Za-z0-9 ]/g, "").split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "M";
  return (
    <div className="merchant-chip">
      <span className="merchant-chip__logo">
        {merchant.logo_url ? <img src={merchant.logo_url} alt={merchant.name + " logo"} /> : initials}
      </span>
      <span className="merchant-chip__text">
        <small>Paying</small>
        <strong>{merchant.name}</strong>
        {host && <span>{host}</span>}
      </span>
    </div>
  );
}

export default function OrderSummary() {
  const { payment, merchant } = useCheckout();
  const [totalRef, animateTotal, setTotal] = useAnimatedNumber();

  useEffect(() => { setTotal(0); }, [setTotal]);
  useEffect(() => {
    if (payment) animateTotal(payment.amount_minor, { duration: 700 });
  }, [payment?.amount_minor]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <aside className="card summary" aria-labelledby="summaryTitle">
      <SummaryHero />

      <div className="summary__body">
        <MerchantChip merchant={merchant} />
        <OrderItems payment={payment} merchant={merchant} />

        <dl className="breakdown">
          <div className="breakdown__row">
            <dt><svg><use href="#i-gift" /></svg>Subtotal</dt>
            <dd id="subtotal">{money(payment?.amount_minor)}</dd>
          </div>
          <div className="breakdown__row">
            <dt><svg><use href="#i-tag" /></svg>Order ID</dt>
            <dd id="orderRef">{payment?.order_id || "—"}</dd>
          </div>
          <div className="breakdown__row">
            <dt><svg><use href="#i-shield-o" /></svg>Payment ID</dt>
            <dd id="paymentRef">{payment?.payment_id || "—"}</dd>
          </div>
        </dl>

        <div className="total">
          <span className="total__label"><span className="total__icon"><svg><use href="#i-tag" /></svg></span>Total Amount</span>
          <strong className="total__value" id="total" ref={totalRef}></strong>
        </div>

        <Features />
      </div>
      <svg className="summary__foot-wave" viewBox="0 0 300 90" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 90C90 85 170 60 230 30 260 15 285 5 300 0V90Z" fill="#2c66ff" opacity=".25" />
        <path d="M40 90c90-6 160-30 210-62 20-12 38-20 50-24v86Z" fill="#1d4ff5" opacity=".85" />
      </svg>
    </aside>
  );
}
