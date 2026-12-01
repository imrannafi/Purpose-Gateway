export const REFUND_REASON = {
  requested_by_customer: "Requested by customer",
  duplicate: "Duplicate payment",
  fraudulent: "Suspected fraud",
  other: "Other",
};

export default function RefundReasonSelect({ id, value, onChange, required }) {
  return (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} required={required}>
      {Object.entries(REFUND_REASON).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  );
}
