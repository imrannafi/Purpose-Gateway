import { useRef, useState } from "react";
import api from "../../services/api.js";
import { money, parseMoneyInput } from "../../lib/format.js";
import { useAppData } from "../../context/AppDataContext.jsx";
import { useModal } from "../../context/ModalContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import RefundReasonSelect from "../ui/RefundReasonSelect.jsx";

/** Full or partial refund of a single transaction (from a row menu or the details dialog). */
export default function RefundModal({ t, remainingMinor }) {
  const { loadBalance, invalidate } = useAppData();
  const { closeModal } = useModal();
  const { toast } = useToast();
  const [amount, setAmount] = useState((remainingMinor / 100).toFixed(2));
  const [reason, setReason] = useState("requested_by_customer");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef(null);

  const onSubmit = async (e) => {
    e.preventDefault();
    const minor = parseMoneyInput(amount);
    const err = minor == null ? "Enter a valid amount with up to 2 decimal places." : minor > remainingMinor ? "Can't refund more than the remaining refundable amount." : "";
    setError(err);
    setInvalid(err ? "true" : "false");
    if (err) return inputRef.current.focus();
    setSubmitting(true);
    try {
      await api.createRefund(t.public_id, { amount_minor: minor, reason });
      closeModal();
      toast(`Refund of ${money(minor, true)} started`);
      invalidate("recent", "transactions");
      loadBalance();
    } catch (ex) {
      setError(ex.message);
      setSubmitting(false);
    }
  };

  return (
    <form id="refundForm" noValidate onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="rfAmount">Refund amount</label>
        <div className="amount-input"><span>৳</span><input id="rfAmount" ref={inputRef} inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={invalid || undefined} /></div>
        <span className="field__hint">Up to {money(remainingMinor, true)} remains refundable for {t.customer_name}.</span>
        <span className="field__error" id="rfErr" role="alert">{error}</span>
      </div>
      <div className="field">
        <label htmlFor="rfReason">Reason</label>
        <RefundReasonSelect id="rfReason" value={reason} onChange={setReason} />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" data-close>Cancel</button>
        <button className="btn btn--primary" type="submit" disabled={submitting}>{submitting ? "Processing…" : "Refund"}</button>
      </div>
    </form>
  );
}
