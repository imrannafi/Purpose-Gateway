/* A friend's share of a group payment: /group/<gp_token>.
   Shows the order and who has paid, and lets this person pay their share with
   any mobile banking provider. Statuses always come from the server. */
import { useCallback, useEffect, useRef, useState } from "react";
import { shareApi, shareTokenFromUrl } from "../api/api.js";
import IconSprite from "../components/common/IconSprite.jsx";
import LogoTile from "../components/common/LogoTile.jsx";
import ProviderGrid from "../components/payment/mobile/ProviderGrid.jsx";
import { bdDigits, formatBd, money } from "../lib/format.js";

const OPEN = ["initiated", "pending", "requires_action"];
const POLL_MS = 5000;

export default function GroupSharePage() {
  const token = useRef(shareTokenFromUrl()).current;
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(token ? "" : "This share link is invalid.");
  const [verifying, setVerifying] = useState(false);
  const [selected, setSelected] = useState(null);
  const [number, setNumber] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (verify = false) => {
    try {
      setData(verify ? await shareApi.verifyReturn(token) : await shareApi.get(token));
    } catch (e) {
      setLoadError(e.message);
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    const back = new URLSearchParams(window.location.search).get("return") === "1";
    if (back) {
      setVerifying(true);
      load(true).finally(() => { setVerifying(false); window.history.replaceState(null, "", window.location.pathname); });
    } else {
      load();
    }
  }, [token, load]);

  const open = data && OPEN.includes(data.payment_status);
  useEffect(() => {
    if (!open) return undefined;
    const id = setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS);
    return () => clearInterval(id);
  }, [open, load]);

  useEffect(() => { if (data?.merchant?.name) document.title = `Your share · ${data.merchant.name}`; }, [data?.merchant?.name]);

  const providers = data?.providers ?? [];
  const p = providers.find((x) => x.code === selected) ?? null;

  const pay = async (e) => {
    e.preventDefault();
    setFormError("");
    const d = bdDigits(number, p?.account_number_length || 10);
    if (!p) { setFormError("Choose a mobile banking provider."); return; }
    if (!new RegExp(`^1[3-9]\\d{${(p.account_number_length || 10) - 2}}$`).test(d)) { setFormError(`Enter your ${p.name} account number.`); return; }
    setBusy(true);
    try {
      const { redirect_url } = await shareApi.pay(token, p.code, "+880" + d);
      window.location.assign(redirect_url);
    } catch (err) {
      setFormError(err.message);
      setBusy(false);
    }
  };

  if (loadError || !data) {
    return (
      <Shell>
        <div className="share-card share-center">
          <h1>{loadError ? "Share link not found" : verifying ? "Confirming your payment…" : "Loading…"}</h1>
          {loadError && <p className="muted">{loadError}</p>}
        </div>
      </Shell>
    );
  }

  const { merchant, payment, group, you } = data;
  const paidMembers = group.members.filter((m) => m.paid).length;
  const pct = Math.round((group.collected_minor / group.total_minor) * 100);
  const fullyPaid = ["succeeded", "partially_refunded", "refunded"].includes(data.payment_status);

  return (
    <Shell environment={payment.environment}>
      <div className="share-card">
        <div className="share-head">
          {merchant.logo_url ? <img src={merchant.logo_url} alt="" className="share-head__logo" /> : <span className="share-head__mono">{merchant.name.slice(0, 1)}</span>}
          <div>
            <small>{you.is_organizer ? "Your group payment at" : `${group.organizer} invited you to split an order at`}</small>
            <h1>{merchant.name}</h1>
          </div>
        </div>

        <div className="share-amount">
          <small>{you.is_organizer ? "Your share" : `${you.name}, your share`}</small>
          <strong>{money(you.share_minor)}</strong>
          <span className="muted">of {money(group.total_minor)} · order {payment.order_id ?? payment.payment_id}</span>
        </div>

        <div className="group-progress">
          <div className="group-progress__top">
            <span><b>{money(group.collected_minor)}</b> collected</span>
            <span>{paidMembers}/{group.members.length} paid</span>
          </div>
          <div className="group-progress__bar"><span style={{ width: `${pct}%` }} /></div>
        </div>
        <ul className="share-members">
          {group.members.map((m, i) => (
            <li key={i}>
              <span>{m.name}{m.is_organizer ? " (organizer)" : ""}</span>
              <span className={"group-pill" + (m.paid ? " is-paid" : "")}>{m.paid ? "Paid" : "Waiting"} · {money(m.share_minor)}</span>
            </li>
          ))}
        </ul>

        {fullyPaid ? (
          <div className="share-done"><svg><use href="#i-check" /></svg><div><strong>Order fully paid</strong><p>Everyone has paid. Thank you!</p></div></div>
        ) : !open ? (
          <div className="share-done is-closed"><svg><use href="#i-x" /></svg><div><strong>This payment is closed</strong><p>The order was cancelled or the link expired. No money was taken for unpaid shares.</p></div></div>
        ) : you.status === "paid" ? (
          <div className="share-done"><svg><use href="#i-check" /></svg><div><strong>You&apos;ve paid your share</strong><p>Waiting for the others. This page updates automatically.</p></div></div>
        ) : (
          <form className="share-pay" onSubmit={pay} noValidate>
            {you.last_error && <p className="attempt-error" role="alert"><svg><use href="#i-alert" /></svg><span><b>Your last attempt didn&apos;t go through.</b> {you.last_error} No money was taken.</span></p>}
            <h2>Pay your share with mobile banking</h2>
            <ProviderGrid providers={providers} selected={selected} onChoose={(code) => setSelected(code)} />
            {p && (
              <div className="share-number">
                <LogoTile provider={p} className="share-number__logo" />
                <div className="input input--lg">
                  <span className="input__prefix">+880</span>
                  <input inputMode="tel" placeholder={p.account_number_length === 11 ? "1XXX-XXXXXX-X" : "1XXX-XXXXXX"} value={number} aria-label={`${p.name} account number`}
                    onChange={(e) => setNumber(formatBd(bdDigits(e.target.value, p.account_number_length || 10)))} />
                </div>
              </div>
            )}
            <p className="form-error" role="alert">{formError}</p>
            <button type="submit" className="pay-btn" disabled={busy}>
              <span className="pay-btn__label">{busy ? "Connecting…" : p ? `Pay ${money(you.share_minor)} with ${p.name}` : `Pay ${money(you.share_minor)}`}</span>
            </button>
          </form>
        )}
        {data.checkout_url && <a className="link-btn share-back" href={data.checkout_url}><svg><use href="#i-arrow-left" /></svg>Back to the checkout</a>}
      </div>
    </Shell>
  );
}

function Shell({ environment, children }) {
  return (
    <div className="share-page">
      <IconSprite />
      {environment === "test" && (
        <div className="dp-banner" role="note">
          <svg><use href="#i-alert" /></svg>
          <span><b>Test mode</b>: part of the Purpose Gateway university showcase. Payments use the demo provider simulator; no real money moves.</span>
        </div>
      )}
      <main className="dp-main">{children}</main>
      <p className="share-foot">Secured by Purpose Gateway</p>
    </div>
  );
}
