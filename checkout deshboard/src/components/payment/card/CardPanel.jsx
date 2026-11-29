/* Card payment: input formatting/validation + interactive 3D card preview. */
import { useEffect, useRef, useState } from "react";
import { useCheckout } from "../../../context/CheckoutContext.jsx";
import { cx, money } from "../../../lib/format.js";
import { useReplay } from "../../../hooks/useReplay.js";
import Field, { fieldAria, fieldState } from "../../common/Field.jsx";
import PayButton from "../../common/PayButton.jsx";
import Card3D from "./Card3D.jsx";
import { DEFAULT_GAPS, detectBrand, validators } from "./cardUtils.js";

const FIELD_IDS = ["cardNumber", "cardName", "cardExpiry", "cardCvv"];

export default function CardPanel({ active, showSeq }) {
  const { api, sessionRef, order, onPaid } = useCheckout();

  const formRef = useRef(null);
  const stageRef = useRef(null);
  const inputs = { cardNumber: useRef(null), cardName: useRef(null), cardExpiry: useRef(null), cardCvv: useRef(null) };
  const saveRef = useRef(null);
  const unflipTimer = useRef(null);

  const [digits, setDigits] = useState("");
  const [prevDigits, setPrevDigits] = useState("");
  const [brandSeq, setBrandSeq] = useState(0);
  const [name, setName] = useState("");
  const [expiryDigits, setExpiryDigits] = useState("");
  const [cvvLen, setCvvLen] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [focus, setFocus] = useState({ zone: null, on: false, tick: 0 });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState("");
  const [shake, setShake] = useState(0);

  const panelEnter = useReplay(formRef, "enter-forward", showSeq);
  useEffect(() => () => clearTimeout(unflipTimer.current), []);

  const brand = detectBrand(digits);
  const total = order?.total_minor || 0;

  /* ---------------- Helpers ---------------- */
  const values = () => ({
    number: inputs.cardNumber.current.value,
    name: inputs.cardName.current.value,
    expiry: inputs.cardExpiry.current.value,
    cvv: inputs.cardCvv.current.value,
  });
  const validatorFor = { cardNumber: validators.cardNumber, cardName: validators.cardName, cardExpiry: validators.cardExpiry, cardCvv: validators.cardCvv };
  const validate = (id) => {
    const msg = validatorFor[id](values());
    setErrors((e) => ({ ...e, [id]: fieldState(msg, inputs[id].current.value) }));
    return !msg;
  };
  const hasError = (id) => !!errors[id]?.msg;

  const moveFocus = (zone) => setFocus((f) => ({ zone, on: true, tick: f.tick + 1 }));
  const hideFocus = () => setFocus((f) => ({ ...f, on: false }));
  const flip = (on) => { clearTimeout(unflipTimer.current); setFlipped(on); };

  /* ---------------- Inputs ---------------- */
  const onNumberInput = () => {
    const input = inputs.cardNumber.current;
    const pos = input.selectionStart;
    const before = input.value.length;
    let d = input.value.replace(/\D/g, "").slice(0, 19);
    const b = detectBrand(d);
    if (b) d = d.slice(0, Math.max(...b.lengths));
    const gaps = b ? b.gaps : DEFAULT_GAPS;
    input.value = d.split("").map((c, i) => (i && gaps.includes(i) ? " " : "") + c).join("");
    const diff = input.value.length - before;
    try { input.setSelectionRange(pos + diff, pos + diff); } catch (_) { /* not supported for this input */ }
    if ((b?.id || "") !== (brand?.id || "")) setBrandSeq((n) => n + 1);
    setPrevDigits(digits);
    setDigits(d);
    moveFocus("number");
    if (hasError("cardNumber")) validate("cardNumber");
  };

  const onNameInput = () => {
    setName(inputs.cardName.current.value);
    moveFocus("name");
    if (hasError("cardName")) validate("cardName");
  };

  const onExpiryInput = (e) => {
    const input = inputs.cardExpiry.current;
    let d = input.value.replace(/\D/g, "").slice(0, 4);
    if (d.length === 1 && +d > 1) d = "0" + d;
    const inputType = e.nativeEvent.inputType;
    const deleting = inputType && inputType.startsWith("delete");
    input.value = d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d.length === 2 && !deleting ? `${d} / ` : d;
    setExpiryDigits(input.value.replace(/\D/g, ""));
    if (hasError("cardExpiry")) validate("cardExpiry");
  };

  const onCvvInput = () => {
    const input = inputs.cardCvv.current;
    input.value = input.value.replace(/\D/g, "");
    setCvvLen(input.value.length);
    flip(true);
    const need = detectBrand(inputs.cardNumber.current.value.replace(/\D/g, ""))?.cvv || 3;
    // Finished → turn back to the front.
    if (input.value.length >= need) unflipTimer.current = setTimeout(() => flip(false), 750);
    if (hasError("cardCvv")) validate("cardCvv");
  };

  const zoneHandlers = (zone) => ({
    "data-zone": zone,
    onFocus: () => {
      if (zone === "cvv") { hideFocus(); flip(true); }
      else { flip(false); moveFocus(zone); }
    },
    onBlur: (e) => {
      const input = e.currentTarget;
      setTimeout(() => {
        const a = document.activeElement;
        if (!formRef.current?.contains(a) || !a.dataset?.zone) { hideFocus(); flip(false); }
      }, 0);
      if (input.value && input.id) validate(input.id);
    },
  });

  /* ---------------- Submit ---------------- */
  const onSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    const results = FIELD_IDS.map((id) => validate(id));
    const bad = FIELD_IDS[results.indexOf(false)];
    if (bad) { inputs[bad].current.focus(); setShake((n) => n + 1); return; }

    const v = values();
    const d = v.number.replace(/\D/g, "");
    const b = detectBrand(d);
    const [mm, yy] = v.expiry.split("/").map((s) => s.trim());
    setLoadingLabel("Securing card…");
    setLoading(true);
    flip(false);
    setProcessing(true);
    try {
      // PAN/CVV go only to the processor's tokenizer — never to our backend.
      const tok = await api.tokenizeCard({ number: d, exp_month: +mm, exp_year: 2000 + +yy, cvc: v.cvv, name: v.name.trim(), brand: b?.id });
      setLoadingLabel("Processing payment…");
      const payment = await api.createPayment({
        checkout_session_id: sessionRef.current.id,
        order_id: order.id,
        method_code: "card",
        provider_code: b?.id || "card",
        amount_minor: order.total_minor,
        currency: order.currency,
        details: {
          token: tok.token, brand: tok.brand || b?.id || "unknown", last4: tok.last4 || d.slice(-4),
          exp_month: +mm, exp_year: 2000 + +yy, cardholder_name: v.name.trim(), save_card: saveRef.current.checked,
        },
      });
      if (payment.status === "requires_action" && payment.redirect_url) { location.assign(payment.redirect_url); return; } // 3-D Secure
      if (payment.status !== "succeeded") throw new Error("The card was not charged. Please try again.");
      onPaid({ payment, method: "card", detail: `${b ? b.label : "Card"} •••• ${d.slice(-4)}` });
    } catch (err) {
      setFormError(err.message || "Payment failed. Please try again.");
      setShake((n) => n + 1);
    } finally {
      setLoading(false);
      setProcessing(false);
    }
  };

  return (
    <form className={cx("panel", panelEnter)} data-panel="card" id="cardForm" noValidate hidden={!active} ref={formRef} onSubmit={onSubmit}>
      <div className="panel__head">
        <span className="panel__icon"><svg><use href="#i-card" /></svg></span>
        <div>
          <h3>Card Details</h3>
          <p>Your details appear on the card as you type</p>
        </div>
        <div className={cx("brands", brand && "has-match")} aria-label="Accepted cards">
          <span className={cx("brand-logo brand-logo--visa", brand?.id === "visa" && "is-match")} data-brand="visa">VISA</span>
          <span className={cx("brand-logo brand-logo--mc", brand?.id === "mastercard" && "is-match")} data-brand="mastercard" aria-label="Mastercard"><i></i><i></i></span>
          <span className={cx("brand-logo brand-logo--amex", brand?.id === "amex" && "is-match")} data-brand="amex">AMERICAN<br />EXPRESS</span>
        </div>
      </div>

      <div className="card-stage" ref={stageRef}>
        <Card3D
          stageRef={stageRef}
          digits={digits}
          prevDigits={prevDigits}
          brand={brand}
          brandSeq={brandSeq}
          name={name}
          expiryDigits={expiryDigits}
          cvvLen={cvvLen}
          flipped={flipped}
          processing={processing}
          focus={focus}
          introSeq={showSeq}
        />
        <span className="card-stage__shadow"></span>
      </div>

      <div className="grid grid--card">
        <Field id="cardNumber" label="Card Number" full error={errors.cardNumber}>
          <div className="input">
            <svg className="input__icon"><use href="#i-card" /></svg>
            <input
              ref={inputs.cardNumber} id="cardNumber" name="cardNumber" inputMode="numeric" autoComplete="cc-number"
              placeholder="1234 5678 9012 3456" maxLength={23} required onInput={onNumberInput}
              {...zoneHandlers("number")} {...fieldAria("cardNumber", errors.cardNumber)}
            />
            <span className="input__brand" id="cardBrand" aria-live="polite">{brand ? (brand.id === "amex" ? "Amex" : brand.label) : ""}</span>
          </div>
        </Field>
        <Field id="cardName" label="Cardholder Name" full error={errors.cardName}>
          <div className="input">
            <svg className="input__icon"><use href="#i-user" /></svg>
            <input
              ref={inputs.cardName} id="cardName" name="cardName" autoComplete="cc-name" placeholder="Name as printed on card"
              maxLength={26} required onInput={onNameInput}
              {...zoneHandlers("name")} {...fieldAria("cardName", errors.cardName)}
            />
          </div>
        </Field>
        <Field id="cardExpiry" label="Expiry Date" error={errors.cardExpiry}>
          <div className="input input--icon-right">
            <input
              ref={inputs.cardExpiry} id="cardExpiry" name="cardExpiry" inputMode="numeric" autoComplete="cc-exp"
              placeholder="MM / YY" maxLength={7} required onInput={onExpiryInput}
              {...zoneHandlers("expiry")} {...fieldAria("cardExpiry", errors.cardExpiry)}
            />
            <svg className="input__icon"><use href="#i-calendar" /></svg>
          </div>
        </Field>
        <Field id="cardCvv" label="CVV" error={errors.cardCvv}>
          <div className="input input--icon-right">
            <input
              ref={inputs.cardCvv} id="cardCvv" name="cardCvv" type="password" inputMode="numeric" autoComplete="cc-csc"
              placeholder="123" maxLength={brand ? brand.cvv : 4} required onInput={onCvvInput}
              {...zoneHandlers("cvv")} {...fieldAria("cardCvv", errors.cardCvv)}
            />
            <svg className="input__icon"><use href="#i-lock" /></svg>
          </div>
        </Field>
      </div>
      <label className="check">
        <input type="checkbox" name="saveCard" id="saveCard" ref={saveRef} />
        <span className="check__box"><svg><use href="#i-check" /></svg></span>
        Save this card for faster checkout
      </label>

      <PayButton type="submit" id="cardPayBtn" label={`Pay ${money(total)}`} loading={loading} loadingLabel={loadingLabel} shake={shake} />
      <p className="form-error" role="alert">{formError}</p>
      <p className="secure-note"><svg><use href="#i-lock" /></svg>Card details are tokenized by the payment processor. Your full card number and CVV never reach our servers.</p>
    </form>
  );
}
