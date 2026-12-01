import { useCallback, useMemo, useState } from "react";
import api from "../services/api.js";
import { STATUS_LABEL, dateTime, money } from "../lib/format.js";
import { downloadCsv, safeCsvCell, toCsv, today } from "../lib/csv.js";
import {
  RECONCILIATION_CLASS, RECONCILIATION_FILE_LIMIT, RECONCILIATION_LABEL,
  filterByProvider, readStatementRows, reconcile,
} from "../lib/reconciliation.js";
import { useViewLoader } from "../hooks/index.js";
import { useAppData } from "../context/AppDataContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/ui/Icon.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";
import SummaryStats from "../components/ui/SummaryStats.jsx";

const PROVIDERS = [
  ["bkash", "bKash"], ["nagad", "Nagad"], ["rocket", "Rocket"], ["upay", "Upay"],
  ["visa", "Visa"], ["mastercard", "Mastercard"], ["bank", "Bank Transfer"],
];

async function getAllInternalTransactions() {
  const pageSize = 100;
  const records = [];
  let page = 1;
  let total = Infinity;
  while (records.length < total) {
    const response = await api.listTransactions({ page, page_size: pageSize });
    records.push(...response.data);
    total = response.total;
    if (!response.data.length || records.length >= total) break;
    page++;
  }
  return records;
}

export default function ReconciliationView({ active }) {
  const { ready } = useAppData();
  const { toast } = useToast();
  const [internal, setInternal] = useState([]);
  const [provider, setProvider] = useState("");
  const [statement, setStatement] = useState({ rows: [], filename: "" });
  const [error, setError] = useState("");
  const [rendered, setRendered] = useState(false); // summary/tables appear after the first render pass, as before

  const load = useCallback(async () => {
    setError("");
    try {
      setInternal(await getAllInternalTransactions());
      setRendered(true);
    } catch (err) {
      console.error(err);
      setError(err.message || "Couldn't load internal transaction records.");
    }
  }, []);

  useViewLoader(active, load, ready);

  const imported = statement.filename.length > 0;
  const internalRows = useMemo(() => filterByProvider(internal, provider), [internal, provider]);
  const results = useMemo(() => (imported ? reconcile(internalRows, statement.rows) : []), [imported, internalRows, statement.rows]);
  const count = (kind) => results.filter((result) => result.result === kind).length;

  const onFile = async (event) => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    setError("");
    if (!provider) {
      setError("Select the provider covered by this statement first.");
      input.value = "";
      return;
    }
    if (file.size > RECONCILIATION_FILE_LIMIT) {
      setError("CSV file must be 10 MB or smaller.");
      input.value = "";
      return;
    }
    try {
      const rows = readStatementRows(await file.text());
      setStatement({ rows, filename: file.name });
      setRendered(true);
    } catch (err) {
      console.error(err);
      setError(err.message || "Couldn't read provider statement.");
    }
  };

  const downloadReport = () => {
    if (!imported) return;
    const headers = ["result", "provider_reference", "internal_transaction_id", "provider_amount_bdt", "internal_amount_bdt", "difference_bdt"];
    const rows = results.map((result) => [
      RECONCILIATION_LABEL[result.result],
      result.statement ? result.statement.reference : "",
      result.internal ? result.internal.public_id : "",
      result.statement ? (result.statement.amount_minor / 100).toFixed(2) : "",
      result.internal ? (result.internal.amount_minor / 100).toFixed(2) : "",
      result.difference_minor == null ? "" : (result.difference_minor / 100).toFixed(2),
    ]);
    downloadCsv(toCsv([headers, ...rows], safeCsvCell), `reconciliation-${today()}.csv`);
    toast(`Downloaded reconciliation report · ${results.length} rows`);
  };

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="reconciliation" aria-label="Reconciliation center">
      <SummaryStats id="reconciliationSummary" stats={rendered ? [
        { label: "Matched", value: count("matched"), hint: "amounts and references agree" },
        { label: "Amount mismatches", value: count("amount_mismatch"), hint: "require review" },
        { label: "Missing in statement", value: count("missing_statement"), hint: "internal transactions unmatched" },
        { label: "Missing internally", value: count("missing_internal"), hint: "provider rows with no internal record" },
      ] : []} />
      <article className="card section-card">
        <div className="card__head">
          <div><h2 className="card__title">Import provider statement</h2><p className="muted section-hint">Upload a CSV to compare provider activity with your internal transaction records.</p></div>
          <button className="btn btn--ghost btn--sm" id="reconciliationReport" type="button" disabled={!imported} onClick={downloadReport}><Icon id="i-download" />Download report</button>
        </div>
        <div className="reconciliation-import">
          <label className="field"><span>Provider covered by statement</span>
            <select id="reconciliationProvider" value={provider} onChange={(e) => { setProvider(e.target.value); setRendered(true); }}>
              <option value="">Select a provider</option>
              <option value="all">All providers (aggregate statement)</option>
              {PROVIDERS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="field"><span>Provider CSV statement</span><input id="reconciliationFile" type="file" accept=".csv,text/csv" onChange={onFile} /></label>
        </div>
        <p className="field__hint">CSV requires a transaction reference column (<code>transaction_id</code>, <code>provider_reference</code> or <code>reference</code>) and an amount column (<code>amount</code>, <code>amount_bdt</code> or <code>amount_minor</code>). Amounts are compared in BDT; <code>amount_minor</code> is in poisha. Imported statements stay in this browser session.</p>
        <p className="field__error" id="reconciliationError" role="alert">{error}</p>
        <p className="muted reconciliation-file-name" id="reconciliationFileName" role="status">
          {imported ? `${statement.filename} · ${statement.rows.length} provider statement rows imported.` : "No provider statement imported."}
        </p>
      </article>
      <article className="card section-card">
        <div className="card__head"><div><h2 className="card__title">Reconciliation results</h2><p className="muted section-hint">Matches use exact transaction or provider reference; amount differences and unmatched records are flagged for review.</p></div></div>
        <div className="table-wrap">
          <table className="table" id="reconciliationTable" hidden={rendered ? !imported || results.length === 0 : false}>
            <thead><tr><th>Statement reference</th><th>Internal transaction</th><th>Internal amount</th><th>Statement amount</th><th>Difference</th><th>Result</th></tr></thead>
            <tbody>
              {results.map((result, i) => {
                const transaction = result.internal;
                const st = result.statement;
                const difference = result.difference_minor;
                return (
                  <tr key={i}>
                    <td>{st ? st.reference : "—"}</td>
                    <td>{transaction ? transaction.public_id : "—"}</td>
                    <td>{transaction ? money(transaction.amount_minor, true) : "—"}</td>
                    <td>{st ? money(st.amount_minor, true) : "—"}</td>
                    <td>{difference == null ? "—" : `${difference > 0 ? "+" : ""}${money(difference, true)}`}</td>
                    <td><StatusBadge tone={RECONCILIATION_CLASS[result.result]}>{RECONCILIATION_LABEL[result.result]}</StatusBadge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="table__empty" id="reconciliationEmpty" hidden={rendered ? imported && results.length > 0 : false}>
          {imported ? "No transactions to reconcile for this provider." : "Import a provider CSV statement to compare transactions."}
        </p>
      </article>
      <article className="card section-card">
        <div className="card__head"><div><h2 className="card__title">Internal transaction records</h2><p className="muted section-hint">Records available for the selected provider.</p></div><button className="btn btn--ghost btn--sm" id="reconciliationRefresh" type="button" onClick={load}><Icon id="i-swap" />Refresh records</button></div>
        <div className="table-wrap">
          <table className="table" id="reconciliationInternalTable" hidden={rendered ? !internalRows.length : false}>
            <thead><tr><th>Transaction</th><th>Provider reference</th><th>Customer</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
            <tbody>
              {internalRows.map((transaction) => (
                <tr key={transaction.public_id}><td className="td-id">{transaction.public_id}</td><td>{transaction.provider_reference || "—"}</td>
                  <td>{transaction.customer_name || "Guest"}</td><td className="td-amount">{money(transaction.amount_minor, true)}</td>
                  <td><StatusBadge tone={transaction.status === "success" ? "success" : transaction.status === "failed" ? "failed" : "pending"}>{STATUS_LABEL[transaction.status] || transaction.status}</StatusBadge></td>
                  <td className="td-date">{dateTime(transaction.created_at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table__empty" id="reconciliationInternalEmpty" hidden={rendered ? internalRows.length > 0 : true}>No internal transactions found.</p>
      </article>
    </section>
  );
}
