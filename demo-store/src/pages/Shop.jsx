import { useState } from "react";
import { DELIVERY_FEE, PRODUCTS, productById } from "../../api/_lib/catalog.js";
import { api, taka } from "../lib.js";

export default function Shop({ cartApi }) {
  const { cart, add, setQty } = cartApi;
  const [form, setForm] = useState({ name: "", email: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const lines = cart.map((l) => ({ ...l, product: productById(l.id) })).filter((l) => l.product);
  const subtotal = lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const total = lines.length ? subtotal + DELIVERY_FEE : 0;

  const checkout = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim()) { setError("Please enter your name."); return; }
    setBusy(true);
    try {
      const { checkout_url } = await api("/api/checkout", {
        method: "POST",
        body: { cart: lines.map((l) => ({ id: l.id, quantity: l.quantity })), customer: form },
      });
      window.location.assign(checkout_url); // → Purpose Gateway hosted checkout
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="shop">
      <section>
        <div className="hero">
          <h1>Crafts with a story</h1>
          <p>
            Kantha, jute, clay and bamboo, made by artisans across Bangladesh. Pay with bKash, Nagad,
            Rocket and 8 more mobile banking providers through Purpose Gateway.
          </p>
        </div>
        <div className="grid">
          {PRODUCTS.map((p) => (
            <article key={p.id} className="product">
              <div className="product__art" style={{ background: p.tone }} aria-hidden="true">{p.emoji}</div>
              <div className="product__body">
                <h2>{p.name}</h2>
                <p>{p.blurb}</p>
                <div className="product__foot">
                  <strong>{taka(p.price)}</strong>
                  <button type="button" className="btn" onClick={() => add(p.id)}>Add to cart</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <aside className="cart" id="cart" aria-label="Cart">
        <h2>Your cart</h2>
        {lines.length === 0 ? (
          <p className="muted">Your cart is empty. Add something you like.</p>
        ) : (
          <>
            <ul className="cart__lines">
              {lines.map((l) => (
                <li key={l.id}>
                  <span className="cart__emoji" aria-hidden="true">{l.product.emoji}</span>
                  <span className="cart__name">{l.product.name}<small>{taka(l.product.price)} each</small></span>
                  <span className="qty">
                    <button type="button" aria-label={`Fewer ${l.product.name}`} onClick={() => setQty(l.id, l.quantity - 1)}>−</button>
                    <span>{l.quantity}</span>
                    <button type="button" aria-label={`More ${l.product.name}`} onClick={() => setQty(l.id, l.quantity + 1)}>+</button>
                  </span>
                </li>
              ))}
            </ul>
            <dl className="totals">
              <div><dt>Subtotal</dt><dd>{taka(subtotal)}</dd></div>
              <div><dt>Delivery</dt><dd>{taka(DELIVERY_FEE)}</dd></div>
              <div className="totals__grand"><dt>Total</dt><dd>{taka(total)}</dd></div>
            </dl>
            <form className="checkout" onSubmit={checkout} noValidate>
              <label>Full name
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" required />
              </label>
              <label>Email <span className="muted">(optional)</span>
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" />
              </label>
              <label>Phone <span className="muted">(optional)</span>
                <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" placeholder="01XXXXXXXXX" />
              </label>
              {error && <p className="error" role="alert">{error}</p>}
              <button type="submit" className="btn btn--pay" disabled={busy}>
                {busy ? "Connecting to Purpose Gateway…" : `Pay ${taka(total)}`}
              </button>
              <p className="secure">🔒 You will pay on the secure Purpose Gateway checkout.</p>
            </form>
          </>
        )}
      </aside>
    </div>
  );
}
