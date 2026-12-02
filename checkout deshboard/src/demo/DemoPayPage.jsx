/* Demo provider simulator (university showcase).
   Stands in for a mobile-banking provider's hosted payment page so the full
   Purpose Gateway flow can be demonstrated without real merchant accounts:
   checkout → this page → approve / decline / simulate a failure → back to the
   checkout, where the gateway verifies the result server-to-server.
   It is labelled as a demo throughout and never asks for a real PIN or OTP. */
import { useCallback, useEffect, useRef, useState } from "react";
import { demoIdFromUrl, demoProviderApi } from "../api/api.js";
import IconSprite from "../components/common/IconSprite.jsx";
import LogoTile from "../components/common/LogoTile.jsx";
import { money } from "../lib/format.js";

const OUTCOMES = [
  { value: "", label: "Approve", hint: "Payment succeeds" },
  { value: "insufficient_balance", label: "Insufficient balance", hint: "Provider declines" },
  { value: "limit_exceeded", label: "Limit exceeded", hint: "Provider declines" },
];
const REDIRECT_SECONDS = 4;
const CARD_OUTCOME = {
  approve: "Approved",
  card_declined: "Declined by the issuing bank",
  insufficient_funds: "Insufficient funds",
};

function useCountdown(iso) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!iso) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [iso]);
  if (!iso) return null;
  const s = Math.max(0, Math.floor((new Date(iso).getTime() - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export default function DemoPayPage() {
  const id = useRef(demoIdFromUrl()).current;
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(id ? null : "This demo payment link is invalid.");
  const [otp, setOtp] = useState("");
  const [outcome, setOutcome] = useState("");
  const [busy, setBusy] = useState(null); // "confirm" | "cancel" | null
  const [formError, setFormError] = useState("");
  const [redirectIn, setRedirectIn] = useState(null);
  const otpRef = useRef(null);
  const remaining = useCountdown(data?.status === "pending" ? data.expires_at : null);

  useEffect(() => {
    if (!id) return;
    demoProviderApi.get(id).then(setData).catch((e) => setLoadError(e.message));
  }, [id]);

  useEffect(() => {
    if (data?.provider?.name) document.title = `${data.provider.name} · Demo payment simulator`;
  }, [data?.provider?.name]);

  // Final state → send the customer back to the checkout, which verifies with the gateway.
  const finished = data && data.status !== "pending";
  useEffect(() => {
    if (!finished) return undefined;
    setRedirectIn(REDIRECT_SECONDS);
    const t = setInterval(() => setRedirectIn((n) => (n > 0 ? n - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [finished]);
  const goBack = useCallback(() => { if (data?.return_url) window.location.assign(data.return_url); }, [data]);
  useEffect(() => { if (redirectIn === 0) goBack(); }, [redirectIn, goBack]);

  const confirm = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!/^\d{6}$/.test(otp)) { setFormError("Enter the 6-digit verification code."); otpRef.current?.focus(); return; }
    setBusy("confirm");
    try {
      setData(await demoProviderApi.authorize(id, otp, outcome || undefined));
    } catch (err) {
      if (err.details?.final) setData(await demoProviderApi.get(id).catch(() => data));
      else { setFormError(err.message); setOtp(""); otpRef.current?.focus(); }
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    setBusy("cancel");
    try { setData(await demoProviderApi.cancel(id)); } catch (err) { setFormError(err.message); } finally { setBusy(null); }
  };

  if (loadError || !data) {
    return (
      <Shell>
        <div className="dp-card dp-center">
          {loadError ? (
            <>
              <span className="dp-result__icon is-fail"><svg><use href="#i-alert" /></svg></span>
              <h1 className="dp-title">Demo payment not found</h1>
              <p className="dp-muted">{loadError}</p>
            </>
          ) : <p className="dp-muted">Loading demo payment…</p>}
        </div>
      </Shell>
    );
  }

  const p = data.provider;
  const isCard = data.kind === "card";
  const isWallet = data.kind === "wallet";
  return (
    <Shell provider={p}>
      <div className="dp-card">
        <div className="dp-head">
          <LogoTile provider={p} className="dp-head__logo" />
          <div>
            <h1 className="dp-title">{isCard ? `${p.name} card` : p.name} payment <span className="dp-tag">Demo</span></h1>
            <p className="dp-muted">{isCard ? "Demo card processor · 3-D Secure" : "Simulated by Purpose Gateway"}</p>
          </div>
        </div>

        <dl className="dp-rows">
          <div><dt>Merchant</dt><dd>{data.merchant_name}</dd></div>
          {data.payer_masked && <div><dt>{isCard ? "Card" : isWallet ? "Wallet" : "Account"}</dt><dd>{data.payer_masked}</dd></div>}
          {isWallet && data.wallet_balance_minor != null && <div><dt>Demo balance</dt><dd>{money(data.wallet_balance_minor)}</dd></div>}
          <div><dt>Amount</dt><dd className="dp-amount">{money(data.amount_minor)}</dd></div>
        </dl>

        {data.status === "pending" ? (
          <form onSubmit={confirm} noValidate>
            <div className="dp-sms" aria-live="polite">
              <span className="dp-sms__icon"><svg><use href="#i-phone" /></svg></span>
              <div>
                <small>{isCard ? "Demo 3-D Secure code from your bank" : "Demo SMS"} (shown here instead of being sent to a phone)</small>
                <p>Your {isCard ? "card" : p.name} verification code is <b className="dp-code">{data.demo_otp}</b></p>
              </div>
              <button type="button" className="btn-sm" onClick={() => { setOtp(data.demo_otp); setFormError(""); }}>Use code</button>
            </div>

            <label className="dp-label" htmlFor="dpOtp">Verification code</label>
            <input
              ref={otpRef} id="dpOtp" className="dp-otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              placeholder="••••••" value={otp} aria-invalid={!!formError}
              onChange={(e) => { setOtp(e.target.value.replace(/\D/g, "").slice(0, 6)); setFormError(""); }}
            />
            <p className="dp-muted dp-small">{data.otp_attempts_left} attempt{data.otp_attempts_left === 1 ? "" : "s"} left · session ends in {remaining}</p>

            {isCard ? (
              <p className="dp-card-outcome">
                Test card outcome: <b className={data.card_scenario === "approve" ? "is-ok" : "is-fail"}>{CARD_OUTCOME[data.card_scenario] ?? "Approved"}</b>
              </p>
            ) : (
            <fieldset className="dp-outcomes">
              <legend className="dp-label">Demo outcome</legend>
              {OUTCOMES.map((o) => (
                <label key={o.value || "approve"} className={"dp-outcome" + (outcome === o.value ? " is-on" : "")}>
                  <input type="radio" name="outcome" value={o.value} checked={outcome === o.value} onChange={() => setOutcome(o.value)} />
                  <span><b>{o.label}</b><small>{o.hint}</small></span>
                </label>
              ))}
            </fieldset>
            )}

            <p className="form-error" role="alert">{formError}</p>
            <div className="dp-actions">
              <button type="button" className="btn-ghost" onClick={cancel} disabled={!!busy}>{busy === "cancel" ? "Cancelling…" : "Cancel"}</button>
              <button type="submit" className="btn-primary" disabled={!!busy}>{busy === "confirm" ? "Processing…" : `Confirm ${money(data.amount_minor)}`}</button>
            </div>
          </form>
        ) : (
          <Result data={data} redirectIn={redirectIn} onBack={goBack} />
        )}
      </div>
    </Shell>
  );
}

function Result({ data, redirectIn, onBack }) {
  const ok = data.status === "authorized";
  return (
    <div className="dp-result" role="status">
      <span className={"dp-result__icon " + (ok ? "is-ok" : "is-fail")}><svg><use href={ok ? "#i-check" : "#i-x"} /></svg></span>
      <h2>{ok ? "Payment approved" : data.failure_code === "customer_cancelled" ? "Payment cancelled" : "Payment declined"}</h2>
      <p className="dp-muted">{ok ? `Demo transaction ID ${data.trx_id}` : data.failure_message}</p>
      <p className="dp-muted dp-small">Returning to the checkout{redirectIn ? ` in ${redirectIn}s` : "…"} so Purpose Gateway can verify the result.</p>
      <button type="button" className="btn-primary" onClick={onBack}>Return to checkout now</button>
    </div>
  );
}

function Shell({ provider, children }) {
  return (
    <div className="dp-page">
      <IconSprite />
      <div className="dp-banner" role="note">
        <svg><use href="#i-alert" /></svg>
        <span>
          <b>Demo payment simulator</b> — a Purpose Gateway university showcase. It stands in for
          {provider ? ` ${provider.name}'s` : " the provider's"} payment page and is not operated by or affiliated with
          {provider?.operator_name ? ` ${provider.operator_name}` : " the provider"}. No real money moves. Never enter a real PIN or OTP.
        </span>
      </div>
      <main className="dp-main">{children}</main>
    </div>
  );
}
