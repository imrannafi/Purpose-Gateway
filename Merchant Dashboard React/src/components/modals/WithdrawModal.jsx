import { useEffect, useRef, useState } from "react";
import api from "../../services/api.js";
import { money, sanitizeDecimal } from "../../lib/format.js";
import { useAppData } from "../../context/AppDataContext.jsx";
import Icon from "../ui/Icon.jsx";
import StatusBadge from "../ui/StatusBadge.jsx";

export default function WithdrawModal({ accounts, rules, max }) {
  const { loadBalance, invalidate } = useAppData();
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState(() => (accounts.find((a) => a.is_default) || accounts[0] || {}).id || "");
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(null); // { payout, account, minor }
  const inputRef = useRef(null);
  const doneRef = useRef(null);

  useEffect(() => { if (done) doneRef.current.focus(); }, [done]);

  const changeAmount = (value) => {
    setAmount(sanitizeDecimal(value));
    setError("");
    setInvalid(false);
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const minor = Math.round(parseFloat(amount || "0") * 100);
    const err = !minor ? "Enter an amount to withdraw." : minor < rules.min_payout_minor ? `Minimum payout is ${money(rules.min_payout_minor)}.` : minor > max ? "That's more than your available balance." : "";
    if (err) { setError(err); setInvalid(true); inputRef.current.focus(); return; }
    setSubmitting(true);
    try {
      const payout = await api.createPayout({ payout_account_id: accountId, amount_minor: minor });
      const account = accounts.find((a) => a.id === payout.payout_account_id);
      invalidate("payouts");
      setDone({ payout, account, minor });
      loadBalance();
    } catch (ex) {
      setError(ex.message);
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <>
        <div className="success-box">
          <div className="success-box__icon"><Icon id="i-check" /></div>
          <h3 style={{ fontSize: 18 }}>Withdrawal requested</h3>
          <p className="muted" style={{ margin: "6px 0 18px" }}>{money(done.minor, true)} is on its way to {done.account.label}. It usually arrives within 1 business day.</p>
        </div>
        <dl className="kv"><dt>Payout ID</dt><dd>{done.payout.public_id}</dd><dt>Status</dt><dd><StatusBadge tone="processing">Processing</StatusBadge></dd></dl>
        <button className="btn btn--primary btn--block" data-close ref={doneRef}>Done</button>
      </>
    );
  }

  return (
    <form id="wdForm" noValidate onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="wdAmount">Amount</label>
        <div className="amount-input"><span>৳</span><input id="wdAmount" ref={inputRef} inputMode="decimal" placeholder="0.00" autoComplete="off" aria-describedby="wdHint wdErr" aria-invalid={invalid ? "true" : undefined} value={amount} onChange={(e) => changeAmount(e.target.value)} /></div>
        <div className="quick-amts">
          {[["25", "25%"], ["50", "50%"], ["100", "Max"]].map(([pct, label]) => (
            <button key={pct} type="button" onClick={() => changeAmount((Math.floor((max * +pct) / 100) / 100).toFixed(2))}>{label}</button>
          ))}
        </div>
        <span className="field__hint" id="wdHint">Available {money(max, true)} · minimum {money(rules.min_payout_minor)}</span>
        <span className="field__error" id="wdErr" role="alert">{error}</span>
      </div>
      <div className="field">
        <label htmlFor="wdAcc">Send to</label>
        <select id="wdAcc" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" data-close>Cancel</button>
        <button className="btn btn--primary" type="submit" disabled={submitting}>{submitting ? "Processing…" : <>Withdraw <Icon id="i-send" /></>}</button>
      </div>
    </form>
  );
}
