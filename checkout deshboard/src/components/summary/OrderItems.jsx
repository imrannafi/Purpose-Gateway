import { money } from "../../lib/format.js";

/** Neutral product thumbnail (no stock imagery): merchant logo if provided, else a bag icon. */
function Thumb({ logoUrl }) {
  return (
    <div className="item__thumb item__thumb--neutral">
      {logoUrl ? <img src={logoUrl} alt="" loading="lazy" /> : <svg aria-hidden="true"><use href="#i-cart" /></svg>}
    </div>
  );
}

/**
 * Lines shown to the customer. Items are informational (sent by the merchant);
 * the charged amount is always the payment amount set server-side.
 */
export default function OrderItems({ payment, merchant }) {
  if (!payment) return <ul className="items" id="orderItems" aria-label="Items in your order"></ul>;
  const items = Array.isArray(payment.items) && payment.items.length
    ? payment.items.map((it, i) => ({
        key: i, name: it.name, quantity: it.quantity || 1,
        lineMinor: Math.round((Number(it.unit_amount) || 0) * 100) * (it.quantity || 1),
      }))
    : [{ key: "payment", name: payment.description || `Payment to ${merchant?.name ?? "merchant"}`, quantity: 1, lineMinor: payment.amount_minor }];

  return (
    <ul className="items" id="orderItems" aria-label="Items in your order">
      {items.map((it) => (
        <li className="item" key={it.key}>
          <Thumb logoUrl={merchant?.logo_url} />
          <div>
            <p className="item__name">{it.name}</p>
            {payment.order_id && <p className="item__meta">{"Order " + payment.order_id}</p>}
          </div>
          <div className="item__price">
            <strong>{money(it.lineMinor)}</strong>
            <span>{"× " + it.quantity}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
