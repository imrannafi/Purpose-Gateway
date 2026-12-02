/* Mobile banking: provider → account number → confirm amount → the provider's
   own secure page (OTP + PIN are entered there, never in this app). When the
   customer comes back, the server verifies the result with the provider. */
import { useEffect, useRef, useState } from "react";
import { useCheckout } from "../../../context/CheckoutContext.jsx";
import { bdDigits, cx, displayPhone, formatBd, money } from "../../../lib/format.js";
import { reducedMotion } from "../../../lib/motion.js";
import { useReplay } from "../../../hooks/useReplay.js";
import Field, { fieldAria, fieldState } from "../../common/Field.jsx";
import LogoTile from "../../common/LogoTile.jsx";
import PayButton from "../../common/PayButton.jsx";
import View from "../../common/View.jsx";
import ProviderGrid from "./ProviderGrid.jsx";

const SUBS = ["provider", "account", "confirm", "verify"];
const SUB_LABELS = ["Provider", "Account", "Confirm", "Verify"];

export default function MobilePanel({ active, showSeq }) {
  const { payment, methodInfo, startAttempt } = useCheckout();
  const providers = methodInfo("mobile")?.providers ?? [];

  const panelRef = useRef(null);
  const numberRef = useRef(null);
  const [selected, setSelected] = useState(null);
  const [sub, setSub] = useState("provider");
  const subRef = useRef("provider");
  const [subDir, setSubDir] = useState("forward");
  const [numberErr, setNumberErr] = useState(undefined);
  const [confirmDigits, setConfirmDigits] = useState("");
  const [confirmError, setConfirmError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [shakeNext, setShakeNext] = useState(0);
  const [shakeProceed, setShakeProceed] = useState(0);

  const panelEnter = useReplay(panelRef, "enter-forward", showSeq);
  const p = providers.find((x) => x.code === selected) ?? null;
  const len = p?.account_number_length || 10;
  const total = payment?.amount_minor || 0;
  const accountDigits = (provider = p) => bdDigits(numberRef.current?.value, provider?.account_number_length || 10);

  const go = (name) => {
    const from = SUBS.indexOf(subRef.current);
    const to = SUBS.indexOf(name);
    subRef.current = name;
    setSubDir(to < from ? "back" : "forward");
    setSub(name);
    if (name === "account") setTimeout(() => numberRef.current?.focus({ preventScroll: true }), 60);
  };

  // Re-opening the method keeps progress; a failed redirect returns to confirm.
  useEffect(() => {
    if (showSeq && subRef.current === "verify") go(selected ? "confirm" : "provider");
  }, [showSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (code) => {
    const np = providers.find((x) => x.code === code);
    if (!np?.available) return;
    setSelected(code);
    if (numberRef.current.value) { numberRef.current.value = formatBd(accountDigits(np)); validateNumber(np); }
    setTimeout(() => go("account"), reducedMotion() ? 0 : 320);
  };

  const numberError = (np) => {
    const d = accountDigits(np);
    const n = np?.account_number_length || 10;
    if (!d) return "Account number is required.";
    if (!new RegExp(`^1[3-9]\\d{${n - 2}}$`).test(d)) {
      return n === 11
        ? `Enter your ${np.name} account number: mobile number + check digit (e.g. 1712-345678-9).`
        : `Enter a valid ${n}-digit number (e.g. 1712-345678).`;
    }
    return "";
  };
  const validateNumber = (np = p) => {
    const m = numberError(np);
    setNumberErr(fieldState(m, numberRef.current.value));
    return !m;
  };

  const onAccountSubmit = (e) => {
    e.preventDefault();
    if (!validateNumber()) { numberRef.current.focus(); setShakeNext((n) => n + 1); return; }
    setConfirmDigits(accountDigits());
    go("confirm");
  };

  /** The server creates the provider payment and returns the provider's hosted page. */
  const proceed = async () => {
    setConfirmError("");
    setConnecting(true);
    try {
      go("verify");
      await startAttempt(p.code, "+880" + confirmDigits);
    } catch (err) {
      setConnecting(false);
      go("confirm");
      setConfirmError(err.message || "Couldn't reach the provider. Please try again.");
      setShakeProceed((n) => n + 1);
    }
  };

  const subIndex = SUBS.indexOf(sub);
  const subtitle = {
    provider: "Choose your mobile banking provider",
    account: `Enter your ${p?.name || ""} account number`,
    confirm: "Review the payment before you approve it",
    verify: `Redirecting to ${p?.name || "your provider"}…`,
  }[sub];

  return (
    <div className={cx("panel", panelEnter)} data-panel="mobile" id="mobilePanel" hidden={!active} ref={panelRef}>
      <div className="panel__head">
        <span className="panel__icon"><svg><use href="#i-phone" /></svg></span>
        <div>
          <h3>Mobile Banking</h3>
          <p id="mfsSubtitle">{subtitle}</p>
        </div>
        <span className="mfs-count" id="mfsCount" hidden={sub !== "provider"}>{`${providers.length} providers`}</span>
      </div>

      <ol className="mini-steps" id="mfsSteps" aria-label="Mobile banking progress">
        {SUBS.map((s, i) => (
          <li key={s} className={cx(i === subIndex && "is-active", i < subIndex && "is-done") || undefined} data-sub={s}>
            <span>{i + 1}</span>{SUB_LABELS[i]}
          </li>
        ))}
      </ol>

      {payment?.last_error && sub === "provider" && (
        <p className="attempt-error" role="alert">
          <svg><use href="#i-alert" /></svg>
          <span><b>Your last attempt didn&apos;t go through.</b> {payment.last_error} No money was taken; choose a provider to try again.</span>
        </p>
      )}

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
                placeholder={len === 11 ? "1XXX-XXXXXX-X" : "1XXX-XXXXXX"}
                maxLength={len + 6 /* room for a pasted +880 prefix; reformatted on input */}
                required
                onInput={() => { numberRef.current.value = formatBd(accountDigits()); if (numberErr?.msg) validateNumber(); }}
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
          {p && payment && (
            <>
              <div className="confirm-card__head">
                <LogoTile provider={p} className="confirm-card__logo" />
                <div><small>Paying with</small><strong>{p.name}</strong></div>
              </div>
              <dl className="confirm-card__rows">
                <div><dt>Account</dt><dd>{displayPhone(confirmDigits)}</dd></div>
                {payment.order_id && <div><dt>Order</dt><dd>{payment.order_id}</dd></div>}
                <div><dt>Amount</dt><dd>{money(total)}</dd></div>
              </dl>
              <div className="confirm-card__total"><span>Total payable</span><strong>{money(total)}</strong></div>
            </>
          )}
        </div>
        <p className="hint">
          <svg><use href="#i-shield-o" /></svg>
          {p?.demo
            ? <span>You&apos;ll be taken to the <b data-mfs-name>{p.name}</b> <b>demo simulator</b>, which stands in for the provider&apos;s page in this showcase. It shows a demo verification code. Never enter a real PIN or OTP.</span>
            : <span>You&apos;ll be taken to <b data-mfs-name>{p ? p.name : "your provider"}</b>&apos;s secure page to enter the OTP sent to your phone and your PIN. Purpose Gateway never sees or stores them.</span>}
        </p>
        <PayButton
          id="mfsProceed"
          label={p ? `Pay ${money(total)} with ${p.name}` : `Pay ${money(total)}`}
          loading={connecting}
          loadingLabel="Connecting…"
          shake={shakeProceed}
          onClick={proceed}
        />
        <button type="button" className="link-btn" onClick={() => go("account")}><svg><use href="#i-arrow-left" /></svg>Edit account number</button>
        <p className="form-error" role="alert">{confirmError}</p>
      </View>

      {/* 4. Hand-over to the provider */}
      <View active={sub === "verify"} dir={subDir} className="sub" data-sub-view="verify">
        <div className="verify">
          <div className="verify__orb is-loading" id="verifyOrb">
            <span className="verify__ring"></span>
            <span className="verify__ring verify__ring--2"></span>
            <span className="verify__logo" id="verifyLogo">{p && <LogoTile provider={p} className="verify__tile" />}</span>
          </div>
          <h4 id="verifyTitle">{`Opening ${p?.name ?? "your provider"}…`}</h4>
          <p id="verifyText">{p?.demo ? "Complete the payment on the demo simulator." : "Complete the OTP and PIN steps on the provider's page."}</p>
        </div>
      </View>
    </div>
  );
}
