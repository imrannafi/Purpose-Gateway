import { useRef, useState } from "react";
import api from "../../services/api.js";
import { money, parseMoneyInput } from "../../lib/format.js";
import { useAppData } from "../../context/AppDataContext.jsx";
import { useModal } from "../../context/ModalContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import RefundReasonSelect from "../ui/RefundReasonSelect.jsx";

const remainingOf = (tx) => tx.amount_minor - (tx.refunded_minor || 0);

/** Refund Management → "Initiate refund": pick any transaction with a refundable balance. */
export default function InitiateRefundModal({ refundable, onDone }) {
  const { loadBalance, invalidate } = useAppData();
  const { closeModal } = useModal();
  const { toast } = useToast();
  const [txId, setTxId] = useState(refundable[0].public_id);
  const [amount, setAmount] = useState((remainingOf(refundable[0]) / 100).toFixed(2));
  const [reason, setReason] = useState("requested_by_customer");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const amountRef = useRef(null);

  const selected = refundable.find((tx) => tx.public_id === txId);
  const remaining = remainingOf(selected);

  const onTransactionChange = (id) => {
    setTxId(id);
    setAmount((remainingOf(refundable.find((tx) => tx.public_id === id)) / 100).toFixed(2));
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    const amountMinor = parseMoneyInput(amount);
    const err = amountMinor == null
      ? "Enter a valid amount with up to 2 decimal places."
      : amountMinor > remaining ? "Refund amount exceeds the remaining refundable balance." : "";
    setError(err);
    if (err) return amountRef.current.focus();
    setSubmitting(true);
    try {
      const result = await api.createRefund(txId, { amount_minor: amountMinor, reason });
      closeModal();
      toast(`Refund ${result.id} submitted`);
      await onDone();
      invalidate("recent", "transactions");
      loadBalance();
    } catch (ex) {
      console.error(ex);
      setError(ex.message || "Couldn't submit refund.");
      setSubmitting(false);
    }
  };

  return (
    <form id="refundRequestForm" noValidate onSubmit={onSubmit}>
      <div className="field"><label htmlFor="refundTransaction">Transaction</label>
        <select id="refundTransaction" required value={txId} onChange={(e) => onTransactionChange(e.target.value)}>
          {refundable.map((tx) => <option key={tx.public_id} value={tx.public_id}>#{tx.public_id} · {tx.customer_name} · {money(remainingOf(tx), true)} refundable</option>)}
        </select>
      </div>
      <div className="field"><label htmlFor="refundRequestAmount">Refund amount</label>
        <div className="amount-input"><span>৳</span><input id="refundRequestAmount" ref={amountRef} inputMode="decimal" autoComplete="off" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <span className="field__hint" id="refundRemainingHint">Maximum refundable balance: {money(remaining, true)}.</span><span className="field__error" id="refundRequestError" role="alert">{error}</span>
      </div>
      <div className="field"><label htmlFor="refundRequestReason">Reason</label>
        <RefundReasonSelect id="refundRequestReason" required value={reason} onChange={setReason} />
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" data-close>Cancel</button>
        <button className="btn btn--primary" type="submit" disabled={submitting}>{submitting ? "Submitting…" : "Submit refund"}</button>
      </div>
    </form>
  );
}
