/* Purpose Wallet: balance, coverage meter, sufficiency check and payment. */
import { useEffect, useRef, useState } from "react";
import { useCheckout } from "../../../context/CheckoutContext.jsx";
import { cx, money } from "../../../lib/format.js";
import { reducedMotion, wait } from "../../../lib/motion.js";
import { useAnimatedNumber } from "../../../hooks/useAnimatedNumber.js";
import { useReplay } from "../../../hooks/useReplay.js";
import BrandMark from "../../common/BrandMark.jsx";
import PayButton from "../../common/PayButton.jsx";

export default function WalletPanel({ active, showSeq }) {
  const { api, sessionRef, order, user, wallet, onPaid, openDetails, backToMethods } = useCheckout();
  const panelRef = useRef(null);
  const [balanceRef, animateBalance, setBalanceText] = useAnimatedNumber();

  const [fill, setFill] = useState(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);

  const panelEnter = useReplay(panelRef, "enter-forward", showSeq);

  const bal = wallet?.balance_minor || 0;
  const amt = order?.total_minor || 0;
  const ready = !!(wallet && order);
  const ok = bal >= amt;
  const pct = amt ? Math.min(100, Math.round((bal / amt) * 100)) : 100;

  // Balance text: plain update on change, counted up from 0 each time the panel opens.
  useEffect(() => { setBalanceText(0); }, [setBalanceText]);
  useEffect(() => {
    if (ready) setBalanceText(bal);
  }, [ready, bal]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (showSeq && ready) animateBalance(bal, { from: 0, duration: 1100 });
  }, [showSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  // Meter fill is applied on the next frame so the width transition runs.
  useEffect(() => {
    if (!ready) return;
    const id = requestAnimationFrame(() => setFill(pct));
    return () => cancelAnimationFrame(id);
  }, [ready, pct, showSeq]);

  const pay = async () => {
    if (!ok) return;
    setError("");
    setPaying(true);
    try {
      const payment = await api.createPayment({
        checkout_session_id: sessionRef.current.id,
        order_id: order.id,
        method_code: "wallet",
        provider_code: "purpose_wallet",
        amount_minor: order.total_minor,
        currency: order.currency,
        details: { wallet_id: wallet.id },
      });
      if (payment.status !== "succeeded") throw new Error("The wallet payment didn't go through. Please try again.");
      // Only the balance figure counts down; the rest of the panel stays as it was
      // behind the success popup. The wallet is re-fetched on restart.
      const newBal = payment.wallet_balance_minor ?? bal - payment.amount_minor;
      animateBalance(newBal, { duration: 900 });
      await wait(reducedMotion() ? 0 : 900);
      onPaid({ payment, method: "wallet", detail: `Purpose Wallet · ${wallet.wallet_number_masked}` });
    } catch (err) {
      setError(err.message || "Payment failed. Please try again.");
      setShake((n) => n + 1);
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className={cx("panel", panelEnter)} data-panel="wallet" id="walletPanel" hidden={!active} ref={panelRef}>
      <div className="panel__head">
        <span className="panel__icon"><svg><use href="#i-wallet" /></svg></span>
        <div>
          <h3>Purpose Wallet</h3>
          <p>Pay instantly from your wallet balance</p>
        </div>
      </div>

      <div className="wallet-stage">
        <div className={cx("wallet-card", ready && !ok && "is-short", paying && "is-paying")} id="walletCard">
          <span className="wallet-card__sheen"></span>
          <span className="wallet-card__orb wallet-card__orb--1"></span>
          <span className="wallet-card__orb wallet-card__orb--2"></span>
          <div className="wallet-card__top">
            <span className="wallet-card__brand">
              <BrandMark />
              Purpose Wallet
            </span>
            <span className="wallet-card__status" id="walletStatus">{!wallet || wallet.status === "active" ? "Active" : wallet.status}</span>
          </div>
          <small className="wallet-card__label">Available balance</small>
          <strong className="wallet-card__balance" id="walletBalance" ref={balanceRef}></strong>
          <div className="wallet-card__bottom">
            <span id="walletHolder">{ready ? user?.full_name || "Wallet holder" : "—"}</span>
            <span id="walletNumber">{ready ? wallet.wallet_number_masked || "" : "•••• ••••"}</span>
          </div>
        </div>
      </div>

      <div className={cx("wallet-meter", ready && !ok && "is-short")} id="walletMeter">
        <div className="wallet-meter__head">
          <span>Balance coverage</span>
          <b id="walletCoverage">{(ready ? pct : 0) + "%"}</b>
        </div>
        <div className="wallet-meter__track"><span id="walletMeterFill" style={fill == null ? undefined : { width: fill + "%" }}></span></div>
      </div>

      <dl className="wallet-rows">
        <div><dt>Available balance</dt><dd id="walletRowBalance">{money(bal)}</dd></div>
        <div><dt>Payment amount</dt><dd id="walletRowAmount">{"- " + money(amt)}</dd></div>
        <div className="wallet-rows__total">
          <dt id="walletRowAfterLabel">{!ready || ok ? "Balance after payment" : "Shortfall"}</dt>
          <dd id="walletRowAfter" className={ready && !ok ? "is-bad" : undefined}>{!ready ? money(0) : ok ? money(bal - amt) : "- " + money(amt - bal)}</dd>
        </div>
      </dl>

      <div className="notice notice--warn is-in" id="walletShort" role="alert" hidden={!ready || ok}>
        <span className="notice__icon"><svg><use href="#i-alert" /></svg></span>
        <div className="notice__body">
          <strong>Insufficient wallet balance</strong>
          <p>You need <b id="walletShortAmount">{money(Math.max(0, amt - bal))}</b> more to pay for this order from your wallet.</p>
          <div className="notice__actions">
            <button type="button" className="btn-sm btn-sm--primary" onClick={() => openDetails("group")}><svg><use href="#i-users" /></svg>Split with Group Payment</button>
            <button type="button" className="btn-sm" onClick={backToMethods}><svg><use href="#i-swap" /></svg>Choose another method</button>
          </div>
        </div>
      </div>

      <PayButton
        id="walletPayBtn"
        label={ready ? `Pay ${money(amt)} from wallet` : "Pay ৳ 0"}
        loading={paying}
        loadingLabel="Paying from wallet…"
        shake={shake}
        disabled={ready && !ok}
        hidden={ready && !ok}
        onClick={pay}
      />
      <p className="form-error" role="alert">{error}</p>
    </div>
  );
}
