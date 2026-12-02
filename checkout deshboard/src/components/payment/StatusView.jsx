import { useCheckout } from "../../context/CheckoutContext.jsx";
import { money } from "../../lib/format.js";

/* Stage shown instead of the method picker when there is nothing to pay:
   no session in the URL, loading, an invalid link, or a final status. */
const COPY = {
  no_session: {
    icon: "i-card", title: "No payment selected",
    text: "This page opens when you click Pay Now on a merchant's website. Return to the merchant to start a payment.",
  },
  loading: { icon: "i-clock", title: "Loading your payment…", text: "Fetching the payment details securely." },
  verifying: { icon: "i-shield-o", title: "Confirming your payment…", text: "We're verifying the result with your payment provider. Please don't close this window." },
  error: { icon: "i-alert", title: "This checkout link isn't valid", text: null },
  cancelled: { icon: "i-x", title: "Payment cancelled", text: "No money was taken. You can return to the merchant to try again." },
  expired: { icon: "i-clock", title: "This payment link has expired", text: "No money was taken. Return to the merchant to start a new payment." },
  failed: { icon: "i-alert", title: "Payment not completed", text: "No money was taken. Return to the merchant to try again." },
  succeeded: { icon: "i-check", title: "Payment successful", text: "Your payment was confirmed by the provider." },
  refunded: { icon: "i-swap", title: "Payment refunded", text: "This payment has been refunded." },
  partially_refunded: { icon: "i-swap", title: "Payment partially refunded", text: "Part of this payment has been refunded." },
};

export default function StatusView() {
  const { phase, error, payment, merchant, session, returnToMerchant } = useCheckout();
  const key = phase !== "ready" ? phase : payment?.status;
  const copy = COPY[key] ?? COPY.failed;
  const text = key === "error" ? error?.message || "Ask the merchant for a new payment link." : copy.text;
  const spinning = phase === "loading" || phase === "verifying";

  return (
    <div className="view status-view" data-view="status">
      <div className={"status-view__icon" + (spinning ? " is-spinning" : "") + (key === "succeeded" ? " is-ok" : "")}>
        <svg><use href={"#" + copy.icon} /></svg>
      </div>
      <h2 id="payTitle" tabIndex={-1}>{copy.title}</h2>
      {text && <p>{text}</p>}
      {payment && phase === "ready" && (
        <dl className="status-view__rows">
          <div><dt>Merchant</dt><dd>{merchant?.name}</dd></div>
          <div><dt>Amount</dt><dd>{money(payment.amount_minor)}</dd></div>
          {payment.order_id && <div><dt>Order ID</dt><dd>{payment.order_id}</dd></div>}
          <div><dt>Payment ID</dt><dd>{payment.payment_id}</dd></div>
        </dl>
      )}
      {session?.redirect_url && (
        <button type="button" className="btn-primary" onClick={() => returnToMerchant()}>
          Return to {merchant?.name ?? "merchant"}
        </button>
      )}
    </div>
  );
}
