/* Return page after the hosted checkout. The query string (?payment_id=…&status=…)
   is only a hint: the order status shown here comes from the store's server,
   which asks Purpose Gateway directly (GET /v1/payments/:id). */
import { useEffect, useRef, useState } from "react";
import { api, PROVIDER_NAMES, STATUS_LABEL, taka } from "../lib.js";

const POLL_MS = 2000;
const POLL_MAX = 15;

export default function OrderResult({ kind, cartApi, navigate, t }) {
  const params = new URLSearchParams(window.location.search);
  const paymentId = params.get("payment_id");
  const orderId = params.get("order_id");
  const [order, setOrder] = useState(null);
  const [error, setError] = useState("");
  const polls = useRef(0);
  const cleared = useRef(false);

  useEffect(() => {
    if (!paymentId) return undefined;
    let timer;
    let alive = true;
    const load = async () => {
      try {
        const { order: o } = await api(`/api/order?id=${encodeURIComponent(paymentId)}`);
        if (!alive) return;
        setOrder(o);
        const settled = !["initiated", "pending", "requires_action"].includes(o.status);
        if (!settled && ++polls.current < POLL_MAX) timer = setTimeout(load, POLL_MS);
      } catch (e) {
        if (alive) setError(e.message);
      }
    };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, [paymentId]);

  const paid = order && ["succeeded", "partially_refunded", "refunded"].includes(order.status);
  useEffect(() => {
    if (paid && cartApi && !cleared.current) { cleared.current = true; cartApi.clear(); }
  }, [paid, cartApi]);

  let icon = "⏳";
  let title = t("Checking your payment…");
  let text = t("We're confirming the payment with Purpose Gateway.");
  if (error) { icon = "⚠️"; title = t("We couldn't load this order"); text = t(error); }
  else if (!paymentId) { icon = "⚠️"; title = t("No order found"); text = t("This page opens after a payment."); }
  else if (paid) { icon = "✅"; title = t("Thank you! Your order is confirmed"); text = t("Payment confirmed by Purpose Gateway. We'll start packing your order."); }
  else if (order && ["cancelled", "expired", "failed"].includes(order.status)) {
    icon = "↩️"; title = t(order.status === "expired" ? "Payment link expired" : "Payment cancelled");
    text = t("No money was taken. Your cart is saved, so you can try again.");
  } else if (order) {
    title = t("Waiting for payment confirmation");
    text = polls.current >= POLL_MAX ? t("This is taking longer than usual. Refresh in a moment.") : text;
  } else if (kind === "cancel") { icon = "↩️"; title = t("Payment cancelled"); text = t("No money was taken. Your cart is saved."); }

  return (
    <div className="result">
      <div className="result__icon" aria-hidden="true">{icon}</div>
      <h1>{title}</h1>
      <p className="muted">{text}</p>
      {order && (
        <dl className="receipt">
          <div><dt>{t("Order")}</dt><dd>{order.order_id ?? orderId}</dd></div>
          <div><dt>{t("Payment ID")}</dt><dd className="mono">{order.payment_id}</dd></div>
          <div><dt>{t("Status")}</dt><dd><span className={`pill pill--${order.status}`}>{t(STATUS_LABEL[order.status] ?? order.status)}</span></dd></div>
          <div><dt>{t("Amount")}</dt><dd>{taka(order.amount)}</dd></div>
          {order.provider && <div><dt>{t("Paid with")}</dt><dd>{PROVIDER_NAMES[order.provider] ?? order.provider}</dd></div>}
          {order.provider_reference && <div><dt>{t("Transaction ID")}</dt><dd className="mono">{order.provider_reference}</dd></div>}
          {Number(order.refunded_amount) > 0 && <div><dt>{t("Refunded")}</dt><dd>{taka(order.refunded_amount)}</dd></div>}
        </dl>
      )}
      <button type="button" className="btn btn--pay result__btn" onClick={() => navigate("/")}>
        {t(paid ? "Continue shopping" : "Back to the shop")}
      </button>
    </div>
  );
}
