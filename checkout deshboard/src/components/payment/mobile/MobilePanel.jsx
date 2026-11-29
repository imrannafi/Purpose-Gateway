/* Mobile banking: provider → account number → confirm amount → provider-hosted
   authorization (OTP + PIN happen on the provider's page) → verification.
   We never collect OTP or PIN in this app. */
import { useEffect, useRef, useState } from "react";
import { useCheckout } from "../../../context/CheckoutContext.jsx";
import { bdDigits, cx, displayPhone, formatBd, maskPhone, money } from "../../../lib/format.js";
import { reducedMotion, wait } from "../../../lib/motion.js";
import { useLatest } from "../../../hooks/useLatest.js";
import { useModal } from "../../../hooks/useModal.js";
import { useReplay } from "../../../hooks/useReplay.js";
import Field, { fieldAria, fieldState } from "../../common/Field.jsx";
import LogoTile from "../../common/LogoTile.jsx";
import PayButton from "../../common/PayButton.jsx";
import View from "../../common/View.jsx";
import ProviderGrid from "./ProviderGrid.jsx";
import ProviderModal from "./ProviderModal.jsx";
import VerifyStatus from "./VerifyStatus.jsx";

const SUBS = ["provider", "account", "confirm", "verify"];
const SUB_LABELS = ["Provider", "Account", "Confirm", "Verify"];
const PENDING_KEY = "pg_pending_mfs";

export default function MobilePanel({ active, showSeq }) {
  const { api, sessionRef, order, providers, provider, loaded, onPaid, resumePaymentId } = useCheckout();

  const panelRef = useRef(null);
  const numberRef = useRef(null);
  const approveRef = useRef(null);
  const paymentRef = useRef(null);   // current mobile payment (requires_action)
  const answeredRef = useRef(false);
  const modal = useModal();

  const [selected, setSelectedState] = useState(null); // provider code
  const selectedRef = useRef(null);
  const [sub, setSub] = useState("provider");
  const subRef = useRef("provider");
  const [subDir, setSubDir] = useState("forward");
  const [numberErr, setNumberErr] = useState(undefined);
  const [confirmDigits, setConfirmDigits] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [shakeNext, setShakeNext] = useState(0);
  const [shakeProceed, setShakeProceed] = useState(0);
  const [verify, setVerify] = useState(null);
  const [modalData, setModalData] = useState(null);

  const panelEnter = useReplay(panelRef, "enter-forward", showSeq);
  const live = useLatest({ providers, order });

  const setSelected = (code) => { selectedRef.current = code; setSelectedState(code); };
  const current = () => live.current.providers.find((p) => p.code === selectedRef.current) || null;
  const accountLen = (p = current()) => p?.account_number_length || 10;
  const accountDigits = (p = current()) => bdDigits(numberRef.current?.value, accountLen(p));

  const p = provider(selected);
  const total = order?.total_minor || 0;

  /* ---------------- Sub-step navigation ---------------- */
  const go = (name) => {
    const from = SUBS.indexOf(subRef.current);
    const to = SUBS.indexOf(name);
    subRef.current = name;
    setSubDir(to < from ? "back" : "forward");
    setSub(name);
    if (name === "account") setTimeout(() => numberRef.current?.focus({ preventScroll: true }), 60);
  };

  /* ---------------- 1. Provider ---------------- */
  const choose = (code) => {
    setSelected(code);
    const np = live.current.providers.find((x) => x.code === code);
    if (numberRef.current.value) { numberRef.current.value = formatBd(accountDigits(np)); validateNumber(np); }
    setTimeout(() => go("account"), reducedMotion() ? 0 : 320);
  };

  /* ---------------- 2. Account ---------------- */
  const numberError = (np) => {
    const d = accountDigits(np);
    const len = accountLen(np);
    if (!d) return "Account number is required.";
    if (!new RegExp(`^1[3-9]\\d{${len - 2}}$`).test(d)) {
      return len === 11
        ? `Enter your ${np.name} account number: mobile number + check digit (e.g. 1712-345678-9).`
        : `Enter a valid ${len}-digit number (e.g. 1712-345678).`;
    }
    return "";
  };
  const validateNumber = (np = current()) => {
    const m = numberError(np);
    setNumberErr(fieldState(m, numberRef.current.value));
    return !m;
  };

  const onNumberInput = () => {
    numberRef.current.value = formatBd(accountDigits());
    if (numberErr?.msg) validateNumber();
  };

  const showConfirm = () => {
    setConfirmDigits(accountDigits());
    go("confirm");
  };

  const onAccountSubmit = (e) => {
    e.preventDefault();
    if (!validateNumber()) { numberRef.current.focus(); setShakeNext((n) => n + 1); return; }
    showConfirm();
  };

  /* ---------------- 4. Verify ---------------- */
  const verifyItems = (stage, failAt) => {
    const cp = current();
    const labels = ["Payment request created", `Authorized on ${cp?.name || "provider"} (OTP & PIN)`, `Verifying with ${cp?.name || "provider"}`];
    return labels.map((label, i) => ({ label, state: failAt === i ? "fail" : i < stage ? "done" : i === stage ? "active" : "todo" }));
  };

  const fail = (msg, at = 1) => {
    paymentRef.current = null; // a declined/failed payment is finished; retry creates a new one
    setVerify({ title: "Payment not completed", text: msg, state: "fail", items: verifyItems(at, at) });
  };

  const verifyPayment = async (paymentId) => {
    const cp = current();
    setVerify({ title: `Verifying with ${cp?.name || "provider"}…`, text: "Confirming the transaction with the provider.", state: "loading", items: verifyItems(2) });
    try {
      const result = await api.getPayment(paymentId);
      if (result.status !== "succeeded") throw new Error(result.status === "cancelled" ? "The payment was cancelled. No money was taken." : "The provider didn't confirm this payment. No money was taken.");
      setVerify({ title: "Payment verified", text: "", state: "done", items: verifyItems(3) });
      sessionStorage.removeItem(PENDING_KEY);
      await wait(reducedMotion() ? 0 : 650);
      onPaid({ payment: result, method: "mobile", detail: `${cp?.name || "Mobile banking"} · ${maskPhone(accountDigits())}` });
    } catch (err) {
      sessionStorage.removeItem(PENDING_KEY);
      fail(err.message, 2);
    }
  };

  const authorize = async (approved) => {
    const cp = current();
    try {
      await api.sandboxAuthorize(paymentRef.current.id, approved);
    } catch (err) { return fail(err.message); }
    if (!approved) return fail(`The payment was cancelled on ${cp.name}. No money was taken.`, 1);
    await verifyPayment(paymentRef.current.id);
  };

  const openSandboxProvider = () => {
    const cp = current();
    setModalData({ provider: cp, masked: maskPhone(accountDigits()), amount: paymentRef.current.amount_minor });
    answeredRef.current = false;
    modal.open({
      initialFocus: approveRef,
      onClose: (reason) => authorize(answeredRef.current && reason === "approve"),
    });
  };
  const onProviderAnswer = (approved) => {
    answeredRef.current = true;
    modal.close(approved ? "approve" : "decline");
  };

  /* ---------------- 3. Confirm → proceed ---------------- */
  const proceed = async () => {
    setConfirmError("");
    const cp = current();
    const o = live.current.order;
    setConnecting(true);
    let payment;
    try {
      payment = await api.initiateMobilePayment({
        checkout_session_id: sessionRef.current.id,
        order_id: o.id,
        provider_code: cp.code,
        amount_minor: o.total_minor,
        currency: o.currency,
        details: { provider: cp.code, wallet_number: "+880" + accountDigits() },
        return_url: location.href.split("?")[0] + `?session=${encodeURIComponent(sessionRef.current.id)}`,
      });
    } catch (err) {
      setConnecting(false);
      setConfirmError(err.message || "Couldn't reach the provider. Please try again.");
      setShakeProceed((n) => n + 1);
      return;
    }
    paymentRef.current = payment;
    setConnecting(false);
    go("verify");

    if (payment.redirect_url) {
      // Live: hand over to the provider's own secure page (OTP + PIN there).
      sessionStorage.setItem(PENDING_KEY, JSON.stringify({ payment_id: payment.id, provider: cp.code, digits: accountDigits() }));
      setVerify({ title: `Redirecting to ${cp.name}…`, text: "Complete the OTP and PIN steps on the provider's page.", state: "loading", items: verifyItems(1) });
      setTimeout(() => location.assign(payment.redirect_url), 700);
      return;
    }

    // Sandbox: simulated provider page.
    setVerify({ title: `Waiting for ${cp.name} approval…`, text: "Approve the payment on the provider's page.", state: "loading", items: verifyItems(1) });
    openSandboxProvider();
  };

  /* Re-entering the method mid-flow keeps progress. After a failed attempt,
     return to the confirm step (provider + number kept) instead of the error. */
  useEffect(() => {
    if (!showSeq) return;
    if (subRef.current === "verify" && !paymentRef.current) {
      if (selectedRef.current) showConfirm(); else go("provider");
    }
  }, [showSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Live mode: the provider redirected back with ?payment_id=… */
  const resumed = useRef(false);
  useEffect(() => {
    if (!resumePaymentId || !loaded || resumed.current) return;
    resumed.current = true;
    let pending = {};
    try { pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) || "{}"); } catch (_) { /* ignore */ }
    if (pending.provider) setSelected(pending.provider);
    if (pending.digits) numberRef.current.value = formatBd(pending.digits);
    paymentRef.current = { id: resumePaymentId };
    go("verify");
    verifyPayment(resumePaymentId);
  }, [resumePaymentId, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const subIndex = SUBS.indexOf(sub);
  const subtitle = {
    provider: "Choose your mobile banking provider",
    account: `Enter your ${p?.name || ""} account number`,
    confirm: "Review the payment before you approve it",
    verify: `Secure verification with ${p?.name || "your provider"}`,
  }[sub];
  const len = accountLen(p);

  return (
    <div className={cx("panel", panelEnter)} data-panel="mobile" id="mobilePanel" hidden={!active} ref={panelRef}>
      <div className="panel__head">
        <span className="panel__icon"><svg><use href="#i-phone" /></svg></span>
        <div>
          <h3>Mobile Banking</h3>
          <p id="mfsSubtitle">{subtitle}</p>
        </div>
        <span className="mfs-count" id="mfsCount" hidden={sub !== "provider"}>{loaded ? `${providers.length} providers` : ""}</span>
      </div>

      <ol className="mini-steps" id="mfsSteps" aria-label="Mobile banking progress">
        {SUBS.map((s, i) => (
          <li key={s} className={cx(i === subIndex && "is-active", i < subIndex && "is-done") || undefined} data-sub={s}>
            <span>{i + 1}</span>{SUB_LABELS[i]}
          </li>
        ))}
      </ol>

      {/* 1. Provider */}
      <View active={sub === "provider"} dir={subDir} className="sub" data-sub-view="provider">
        <ProviderGrid providers={providers} selected={selected} onChoose={choose} />
      </View>

      {/* 2. Account number */}
      <View as="form" active={sub === "account"} dir={subDir} className="sub" data-sub-view="account" id="mfsAccountForm" noValidate onSubmit={onAccountSubmit}>
        <div className="mfs-selected" id="mfsSelected">
          {p && (
            <>
              <LogoTile provider={p} className="mfs-selected__logo" />
              <div className="mfs-selected__text"><strong>{p.name}</strong><span>{p.operator_name}</span></div>
              <button type="button" className="btn-sm" onClick={() => go("provider")}><svg><use href="#i-swap" /></svg>Change</button>
            </>
          )}
        </div>
        <div className="grid">
          <Field id="mfsNumber" labelId="mfsNumberLabel" label={p ? `${p.name} Account Number` : "Account Number"} full error={numberErr}>
            <div className="input input--lg">
              <span className="input__prefix">+880</span>
              <input
                ref={numberRef} id="mfsNumber" name="mfsNumber" inputMode="tel" autoComplete="tel-national"
                placeholder={!p ? "1XXX-XXXXXX" : len === 11 ? "1XXX-XXXXXX-X" : "1XXX-XXXXXX"}
                maxLength={p ? len + 6 /* room for a pasted +880 prefix; reformatted on input */ : 12}
                required onInput={onNumberInput}
                onBlur={() => { if (numberRef.current.value) validateNumber(); }}
                {...fieldAria("mfsNumber", numberErr)}
              />
            </div>
          </Field>
        </div>
        <PayButton type="submit" className="pay-btn--md" icon={null} label="Next" shake={shakeNext} />
      </View>

      {/* 3. Confirm amount */}
      <View active={sub === "confirm"} dir={subDir} className="sub" data-sub-view="confirm">
        <div className="confirm-card" id="mfsConfirm">
          {p && order && (
            <>
              <div className="confirm-card__head">
                <LogoTile provider={p} className="confirm-card__logo" />
                <div><small>Paying with</small><strong>{p.name}</strong></div>
              </div>
              <dl className="confirm-card__rows">
                <div><dt>Account</dt><dd>{displayPhone(confirmDigits)}</dd></div>
                <div><dt>Order</dt><dd>{order.order_number}</dd></div>
                <div><dt>Amount</dt><dd>{money(total)}</dd></div>
                <div><dt>Gateway fee</dt><dd className="is-free">Free</dd></div>
              </dl>
              <div className="confirm-card__total"><span>Total payable</span><strong>{money(total)}</strong></div>
            </>
          )}
        </div>
        <p className="hint">
          <svg><use href="#i-shield-o" /></svg>
          <span>You&apos;ll be taken to <b data-mfs-name>{p ? p.name : "your provider"}</b>&apos;s secure page to enter the OTP sent to your phone and your PIN. Purpose Gateway never sees or stores them.</span>
        </p>
        <PayButton
          id="mfsProceed"
          label={p ? `Pay ${money(total)} with ${p.name}` : "Pay ৳ 0"}
          loading={connecting}
          loadingLabel="Connecting…"
          shake={shakeProceed}
          onClick={proceed}
        />
        <button type="button" className="link-btn" onClick={() => go("account")}><svg><use href="#i-arrow-left" /></svg>Edit account number</button>
        <p className="form-error" role="alert">{confirmError}</p>
      </View>

      {/* 4. Verification */}
      <View active={sub === "verify"} dir={subDir} className="sub" data-sub-view="verify">
        <VerifyStatus provider={p} status={verify} onRetry={showConfirm} />
      </View>

      <ProviderModal
        controller={modal}
        provider={modalData?.provider}
        maskedAccount={modalData?.masked}
        amountMinor={modalData?.amount}
        approveRef={approveRef}
        onAnswer={onProviderAnswer}
      />
    </div>
  );
}
