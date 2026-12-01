import { useCallback, useEffect, useRef, useState } from "react";
import api from "../services/api.js";
import { STATUS_LABEL, dateTime, money } from "../lib/format.js";
import { useViewLoader } from "../hooks/index.js";
import { useAppData } from "../context/AppDataContext.jsx";
import { useActions } from "../context/ActionsContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/ui/Icon.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";

const payoutTone = (status) => (status === "completed" || status === "settled" ? "success" : status === "failed" ? "failed" : "processing");

export default function PayoutsView({ active }) {
  const { ready, versions } = useAppData();
  const { openWithdraw } = useActions();
  const { toast } = useToast();
  const [data, setData] = useState(null); // { balance, payouts, accounts }
  const [busyAccount, setBusyAccount] = useState(null);

  const load = useCallback(async () => {
    try {
      const [balance, payouts, accountData] = await Promise.all([api.getBalance(), api.listPayouts(), api.listPayoutAccounts()]);
      setData({ balance, payouts, accounts: accountData.accounts });
    } catch (err) {
      console.error(err);
      toast("Couldn't load payout information.", "error");
    }
  }, [toast]);

  useViewLoader(active, load, ready);

  // A withdrawal from the dialog refreshes this page while it's open.
  const seenVersion = useRef(versions.payouts);
  useEffect(() => {
    if (seenVersion.current === versions.payouts) return;
    seenVersion.current = versions.payouts;
    if (active) load();
  }, [versions.payouts, active, load]);

  const setDefault = async (id) => {
    setBusyAccount(id);
    try {
      await api.setDefaultPayoutAccount(id);
      await load();
      toast("Default payout account updated");
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't update payout account.", "error");
    } finally {
      setBusyAccount(null);
    }
  };

  const accountById = data ? Object.fromEntries(data.accounts.map((account) => [account.id, account])) : {};

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="payouts" aria-label="Payouts">
      <div className="payout-summary card">
        <div>
          <span className="eyebrow">Available to withdraw</span>
          <strong id="payoutBalance">{data ? money(data.balance.available_minor, true) : "৳ 0.00"}</strong>
          <span className="muted" id="payoutPending">{data ? (data.balance.pending_minor ? `${money(data.balance.pending_minor, true)} pending settlement` : "No pending settlement") : ""}</span>
        </div>
        <button className="btn btn--primary" onClick={openWithdraw}>Withdraw funds <Icon id="i-send" /></button>
      </div>
      <article className="card section-card">
        <div className="card__head"><div><h2 className="card__title">Payout history</h2><p className="muted section-hint">Recent withdrawals and their status.</p></div></div>
        <div className="table-wrap">
          <table className="table" id="payoutsTable" hidden={data ? data.payouts.length === 0 : false}>
            <thead><tr><th>Payout ID</th><th>Destination</th><th>Amount</th><th>Fee</th><th>Status</th><th>Requested</th></tr></thead>
            <tbody>
              {data && data.payouts.map((payout) => {
                const account = accountById[payout.payout_account_id];
                const status = payout.status || "processing";
                return (
                  <tr key={payout.id}><td className="td-id">{payout.public_id}</td><td>{account ? account.label : "Unknown account"}</td>
                    <td className="td-amount">{money(payout.amount_minor, true)}</td><td>{money(payout.fee_minor || 0, true)}</td>
                    <td><StatusBadge tone={payoutTone(status)}>{STATUS_LABEL[status] || status}</StatusBadge></td>
                    <td className="td-date">{dateTime(payout.requested_at)}</td></tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="table__empty" id="payoutsEmpty" hidden={data ? data.payouts.length > 0 : true}>No payouts yet. Your withdrawal requests will appear here.</p>
      </article>
      <article className="card section-card">
        <div className="card__head"><div><h2 className="card__title">Payout accounts</h2><p className="muted section-hint">Choose where future withdrawals are sent.</p></div></div>
        <div className="account-list" id="payoutAccounts">
          {data && (data.accounts.length ? data.accounts.map((account) => (
            <div key={account.id} className="account-row"><div><strong>{account.label}</strong><small>{account.bank_name} · {account.status}</small></div>
              <button className={"btn " + (account.is_default ? "btn--primary" : "btn--ghost") + " btn--sm"} disabled={account.is_default || busyAccount === account.id} onClick={() => setDefault(account.id)}>
                {account.is_default ? "Default" : "Set as default"}</button></div>
          )) : <p className="muted">No payout accounts are connected.</p>)}
        </div>
      </article>
    </section>
  );
}
