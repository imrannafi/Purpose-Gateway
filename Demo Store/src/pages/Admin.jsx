/* Store admin: recent orders (read from Purpose Gateway) and refunds.
   Protected by STORE_ADMIN_PASSWORD on the server. */
import { useState } from "react";
import { api, PROVIDER_NAMES, STATUS_LABEL, taka } from "../lib.js";

export default function Admin() {
  const [password, setPassword] = useState(() => sessionStorage.getItem("nb_admin") || "");
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(null);

  const headers = { "x-admin-password": password };
  const load = async (e) => {
    e?.preventDefault();
    setError("");
    setBusy("load");
    try {
      const data = await api("/api/orders", { headers });
      sessionStorage.setItem("nb_admin", password);
      setOrders(data.orders);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const refund = async (o) => {
    const left = Number(o.amount) - Number(o.refunded_amount || 0);
    const input = window.prompt(`Refund how much for ${o.order_id}? (max ${left} BDT, leave empty for the full remaining amount)`, "");
    if (input === null) return;
    setError("");
    setBusy(o.payment_id);
    try {
      await api("/api/orders", { method: "POST", headers, body: { action: "refund", payment_id: o.payment_id, amount: input.trim() } });
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  if (!orders) {
    return (
      <form className="admin-login" onSubmit={load}>
        <h1>Store admin</h1>
        <p className="muted">Orders and refunds, read live from Purpose Gateway.</p>
        <label>Admin password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--pay" disabled={busy === "load"}>{busy === "load" ? "Loading…" : "Open orders"}</button>
      </form>
    );
  }

  return (
    <div className="admin">
      <div className="admin__head">
        <h1>Orders</h1>
        <button type="button" className="btn" onClick={() => load()} disabled={!!busy}>{busy === "load" ? "Refreshing…" : "Refresh"}</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {orders.length === 0 ? <p className="muted">No orders yet. Place one from the shop.</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Order</th><th>Customer</th><th>Items</th><th>Amount</th><th>Status</th><th>Provider</th><th></th></tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const refundable = ["succeeded", "partially_refunded"].includes(o.status);
                return (
                  <tr key={o.payment_id}>
                    <td><b>{o.order_id}</b><small className="mono">{o.payment_id}</small></td>
                    <td>{o.customer_name ?? "—"}</td>
                    <td className="small">{o.cart.split(",").join(", ")}</td>
                    <td>{taka(o.amount)}{Number(o.refunded_amount) > 0 && <small>−{taka(o.refunded_amount)} refunded</small>}</td>
                    <td><span className={`pill pill--${o.status}`}>{STATUS_LABEL[o.status] ?? o.status}</span>{o.failure && !refundable && o.status !== "refunded" && <small>{o.failure}</small>}</td>
                    <td>{o.provider ? PROVIDER_NAMES[o.provider] ?? o.provider : "—"}{o.provider_reference && <small className="mono">{o.provider_reference}</small>}</td>
                    <td>{refundable && <button type="button" className="btn btn--small" disabled={!!busy} onClick={() => refund(o)}>{busy === o.payment_id ? "…" : "Refund"}</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
