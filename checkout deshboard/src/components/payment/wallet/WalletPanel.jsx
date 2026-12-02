/* Purpose Wallet: enter the wallet's mobile number, then approve on the wallet
   page (the demo simulator in this showcase, which has a demo balance). */
import { useRef, useState } from "react";
import { useCheckout } from "../../../context/CheckoutContext.jsx";
import { bdDigits, cx, formatBd, money } from "../../../lib/format.js";
import { useReplay } from "../../../hooks/useReplay.js";
import Field, { fieldAria, fieldState } from "../../common/Field.jsx";
import PayButton from "../../common/PayButton.jsx";

export default function WalletPanel({ active, showSeq }) {
  const { payment, methodInfo, startAttempt } = useCheckout();
  const provider = (methodInfo("wallet")?.providers ?? []).find((p) => p.available) ?? null;
  const panelRef = useRef(null);
  const numberRef = useRef(null);
  const [err, setErr] = useState(undefined);
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(0);
  const panelEnter = useReplay(panelRef, "enter-forward", showSeq);
  const total = payment?.amount_minor || 0;

  const digits = () => bdDigits(numberRef.current?.value, 10);
  const validate = () => {
    const d = digits();
    const msg = !d ? "Wallet number is required." : /^1[3-9]\d{8}$/.test(d) ? "" : "Enter a valid 10-digit number (e.g. 1712-345678).";
    setErr(fieldState(msg, numberRef.current.value));
    return !msg;
  };

  const pay = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!validate()) { numberRef.current.focus(); setShake((n) => n + 1); return; }
    setLoading(true);
    try {
      if (!provider) throw new Error("Purpose Wallet is not available right now.");
      await startAttempt(provider.code, "+880" + digits());
    } catch (error) {
      setFormError(error.message || "Couldn't open your wallet. Please try again.");
      setShake((n) => n + 1);
      setLoading(false);
    }
  };

  return (
    <form className={cx("panel", panelEnter)} data-panel="wallet" hidden={!active} ref={panelRef} onSubmit={pay} noValidate>
      <div className="panel__head">
        <span className="panel__icon"><svg><use href="#i-wallet" /></svg></span>
        <div>
          <h3>Purpose Wallet</h3>
          <p>Pay from your wallet balance</p>
        </div>
      </div>

      {payment?.last_error && (
        <p className="attempt-error" role="alert">
          <svg><use href="#i-alert" /></svg>
          <span><b>Your last attempt didn&apos;t go through.</b> {payment.last_error} No money was taken.</span>
        </p>
      )}

      <div className="wallet-card">
        <span className="wallet-card__icon"><svg><use href="#i-wallet" /></svg></span>
        <div>
          <strong>Purpose Wallet</strong>
          <small>Balance and approval happen on your wallet page</small>
        </div>
        <span className="wallet-card__amount">{money(total)}</span>
      </div>

      <div className="grid">
        <Field id="walletNumber" label="Wallet mobile number" full error={err}>
          <div className="input input--lg">
            <span className="input__prefix">+880</span>
            <input
              ref={numberRef} id="walletNumber" inputMode="tel" autoComplete="tel-national" placeholder="1XXX-XXXXXX" maxLength={16}
              onInput={() => { numberRef.current.value = formatBd(digits()); if (err?.msg) validate(); }}
              onBlur={() => { if (numberRef.current.value) validate(); }}
              {...fieldAria("walletNumber", err)}
            />
          </div>
        </Field>
      </div>

      {provider?.demo && (
        <p className="hint">
          <svg><use href="#i-shield-o" /></svg>
          <span>You&apos;ll approve on the <b>Purpose Wallet demo simulator</b> (demo balance ৳50,000). It shows a demo verification code. Never enter a real PIN.</span>
        </p>
      )}
      <PayButton type="submit" label={`Pay ${money(total)} with Purpose Wallet`} loading={loading} loadingLabel="Opening your wallet…" shake={shake} />
      <p className="form-error" role="alert">{formError}</p>
    </form>
  );
}
