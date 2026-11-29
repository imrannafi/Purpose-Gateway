import { Fragment } from "react";
import { money } from "../../lib/format.js";
import LaptopIllustration from "./LaptopIllustration.jsx";

function OrderItem({ item }) {
  const a = item.variant_attributes || {};
  const meta = [a.screen, a.ram, a.storage].filter(Boolean);
  return (
    <li className="item">
      <div className="item__thumb">
        {item.image_url ? <img src={item.image_url} alt="" loading="lazy" /> : <LaptopIllustration />}
      </div>
      <div>
        <p className="item__name">{item.product_name}</p>
        {meta.length > 0 && (
          <p className="item__meta">
            {meta.map((m, i) => <Fragment key={i}>{i > 0 && <i>•</i>}{m}</Fragment>)}
          </p>
        )}
        {a.color && <span className="item__chip">{a.color}</span>}
      </div>
      <div className="item__price">
        <strong>{money(item.line_total_minor)}</strong>
        <span>{"× " + item.quantity}</span>
      </div>
    </li>
  );
}

export default function OrderItems({ items = [] }) {
  return (
    <ul className="items" id="orderItems" aria-label="Items in your order">
      {items.map((it) => <OrderItem key={it.id} item={it} />)}
    </ul>
  );
}
