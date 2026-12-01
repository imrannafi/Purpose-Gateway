import { STATUS_LABEL, dateTime, money } from "../../lib/format.js";
import { useToast } from "../../context/ToastContext.jsx";
import { useActions } from "../../context/ActionsContext.jsx";
import Icon from "../ui/Icon.jsx";
import StatusBadge from "../ui/StatusBadge.jsx";

export default function TransactionDetailsModal({ t }) {
  const { copyText } = useToast();
  const { openRefund } = useActions();
  const refundable = ["success", "partially_refunded"].includes(t.status);
  return (
    <>
      <dl className="kv">
        <dt>Status</dt><dd><StatusBadge tone={t.status}>{STATUS_LABEL[t.status] || t.status}</StatusBadge></dd>
        <dt>Amount</dt><dd>{money(t.amount_minor, true)}</dd>
        <dt>Fee</dt><dd>{money(t.fee_minor, true)}</dd>
        <dt>Net</dt><dd>{money(t.net_minor, true)}</dd>
        {t.refunded_minor ? <><dt>Refunded</dt><dd>{money(t.refunded_minor, true)}</dd></> : null}
        <dt>Customer</dt><dd>{t.customer_name}<br /><span className="muted">{t.customer_email || ""}</span></dd>
        <dt>Method</dt><dd>{t.provider_name} {t.card_last4 ? "•••• " + t.card_last4 : t.payer_account_masked || ""}</dd>
        <dt>Reference</dt><dd>{t.provider_reference || "—"}</dd>
        <dt>Date</dt><dd>{dateTime(t.created_at)}</dd>
        {t.is_duplicate && <><dt>Duplicate check</dt><dd><span className="duplicate-detail"><Icon id="i-alert" />Potential duplicate{t.duplicate_of ? ` of ${t.duplicate_of}` : " payment attempt"}</span></dd></>}
        {t.failure_message && <><dt>Reason</dt><dd>{t.failure_message}</dd></>}
      </dl>
      <div className="form-actions">
        <button className="btn btn--ghost" onClick={() => copyText(t.public_id, `Copied ${t.public_id}`)}><Icon id="i-copy" />Copy ID</button>
        {refundable && <button className="btn btn--primary" onClick={() => openRefund(t.public_id)}>{t.refunded_minor ? "Refund remaining" : "Issue refund"}</button>}
      </div>
    </>
  );
}
