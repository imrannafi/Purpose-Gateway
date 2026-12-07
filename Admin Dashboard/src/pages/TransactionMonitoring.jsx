import { useEffect, useRef } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import EmptyRow from '../components/common/EmptyRow.jsx';
import Dialog from '../components/common/Dialog.jsx';
import ProviderLogo from '../components/common/ProviderLogo.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData, useEscape } from '../hooks/usePageData.js';
import { DEFAULT_TRANSACTION_FILTERS, sessionState } from '../state/sessionState.js';
import { fmtDateTime, money, nfIN } from '../lib/format.js';
import { downloadCsv, toCsv } from '../lib/csv.js';
import { identifyDuplicateAttempts, transactionStatusClass, transactionStatusLabel } from '../lib/labels.js';

const TRANSACTION_STATUSES = ['successful', 'failed', 'pending', 'processing', 'refunded'];
const FILTER_KEYS = ['id', 'merchantId', 'providerId', 'status', 'from', 'to', 'amountMin', 'amountMax'];

function TransactionStatus({ status }) {
  return <span className={`merchant-status transaction-status--${transactionStatusClass(status)}`}>{transactionStatusLabel(status)}</span>;
}

async function loadTransactionDetails(id, knownTransactions) {
  const transaction = await DataService.getTransaction(id);
  const annotated = identifyDuplicateAttempts(knownTransactions || await DataService.getTransactions());
  const selected = annotated.find((item) => item.id === transaction.id) || transaction;
  const duplicates = selected.duplicateDetected
    ? annotated.filter((item) => item.id !== selected.id && item.duplicateDetected && item.merchantId === selected.merchantId && item.reference === selected.reference && item.amount === selected.amount)
    : [];
  return { transaction, selected, duplicates };
}

function TransactionDetailsDialog({ details, onClose, onOpen }) {
  const { transaction, selected, duplicates } = details;
  const failed = transaction.status === 'failed';
  const history = [...transaction.history].sort((a, b) => new Date(a.at) - new Date(b.at));
  const investigation = failed ? (transaction.investigation || {}) : null;
  const apiAttempts = Array.isArray(investigation?.apiAttempts) ? investigation.apiAttempts : [];
  const initiatedAt = investigation?.initiatedAt || transaction.createdAt;
  const retryAttempts = Number.isInteger(investigation?.retryAttempts) && investigation.retryAttempts >= 0
    ? investigation.retryAttempts
    : Math.max(apiAttempts.length - 1, 0);

  return (
    <Dialog id="transactionDetailsDialog" className="transaction-details-dialog" backdropClassName="transaction-dialog-backdrop" labelledBy="transactionDetailsTitle" onClose={onClose}>
      <header className="merchant-profile-head"><div className="transaction-details-heading"><span className={`merchant-summary-icon ${failed ? 'merchant-summary-icon--red' : 'merchant-summary-icon--blue'}`}><Icon name={failed ? 'excl' : 'card'} /></span><div><p className="merchant-eyebrow">{failed ? 'FAILED PAYMENT INVESTIGATION' : 'TRANSACTION DETAILS'}</p><h2 id="transactionDetailsTitle">{transaction.id}</h2><span className="merchant-profile-meta">{fmtDateTime(transaction.createdAt)}</span></div></div><button type="button" className="merchant-icon-action" aria-label="Close transaction details" onClick={onClose}><Icon name="x" /></button></header>
      <div className="merchant-profile-content">
        {investigation && (
          <section className="transaction-investigation" aria-labelledby="transactionInvestigationTitle">
            <header><h3 id="transactionInvestigationTitle"><Icon name="alert" /> Transaction Investigation Center</h3><span className="merchant-status transaction-status--rejected">Failed payment</span></header>
            <dl className="transaction-investigation__summary">
              <div><dt>Transaction initiation time</dt><dd>{fmtDateTime(initiatedAt)}</dd></div>
              <div><dt>Selected payment provider</dt><dd>{investigation.selectedProvider || transaction.providerName}</dd></div>
              <div><dt>Retry attempts</dt><dd>{nfIN.format(retryAttempts)}</dd></div>
              <div><dt>Final transaction status</dt><dd><TransactionStatus status={transaction.status} /></dd></div>
            </dl>
            <h4>Provider API request and response status</h4>
            {apiAttempts.length
              ? (
                <ol className="transaction-api-attempts">
                  {apiAttempts.map((attempt, index) => (
                    <li key={index}>
                      <div className="transaction-api-attempt__head"><strong>Attempt {attempt.attempt}</strong><time>{fmtDateTime(attempt.at)}</time></div>
                      <div className="transaction-api-attempt__statuses">
                        <div><span>Request</span><strong>{attempt.requestStatus || 'Not recorded'}</strong><small>{attempt.requestHttpStatus || 'HTTP status not recorded'}</small></div>
                        <div><span>Response</span><strong>{attempt.responseStatus || 'Not recorded'}</strong><small>{attempt.responseHttpStatus || 'HTTP status not recorded'}</small></div>
                        <div><span>Latency</span><strong>{Number.isFinite(attempt.latencyMs) ? `${nfIN.format(attempt.latencyMs)} ms` : 'Not recorded'}</strong></div>
                      </div>
                    </li>
                  ))}
                </ol>
              )
              : <p className="transaction-api-empty">No provider API attempt statuses were recorded.</p>}
            <p className="transaction-log-safety"><Icon name="check" /> Only status metadata is shown. Credentials, authorization headers, raw payloads, card numbers, and bank details must be excluded from investigation logs.</p>
            <p className="transaction-investigation__reason"><strong>Failure reason</strong><span>{transaction.failureReason || 'Provider reported a failed payment without a reason.'}</span></p>
          </section>
        )}
        {selected.duplicateDetected && <section className="transaction-duplicate-notice transaction-duplicate-detail"><Icon name="copy" /><span><strong>Possible duplicate attempt group · {selected.duplicateAttempts} attempts</strong><small>Same merchant, order reference, and amount. Check provider settlement before resolving.</small></span></section>}
        {duplicates.length > 0 && (
          <section className="transaction-related"><h3>Related attempts</h3>
            {duplicates.map((item) => <button key={item.id} type="button" className="transaction-related-item" onClick={() => onOpen(item.id)}><span>{item.id} · {transactionStatusLabel(item.status)}</span><strong>{money.format(item.amount)}</strong></button>)}
          </section>
        )}
        <section className="merchant-detail-card"><h3>Payment and merchant information</h3><dl className="merchant-details transaction-detail-grid">
          <div><dt>Status</dt><dd><TransactionStatus status={transaction.status} /></dd></div>
          <div><dt>Amount</dt><dd>{money.format(transaction.amount)} {transaction.currency}</dd></div>
          <div><dt>Merchant</dt><dd>{transaction.merchantName}</dd></div>
          <div><dt>Payment provider</dt><dd>{transaction.providerName}</dd></div>
          <div><dt>Payment method</dt><dd>{transaction.paymentMethod}</dd></div>
          <div><dt>Order reference</dt><dd>{transaction.reference || '—'}</dd></div>
          <div><dt>Customer</dt><dd>{transaction.customer}</dd></div>
          <div><dt>Contact</dt><dd>{transaction.customerPhone}</dd></div>
          <div><dt>Provider reference</dt><dd>{transaction.providerReference || '—'}</dd></div>
        </dl></section>
        <section className="merchant-detail-card transaction-history-card"><h3>Transaction lifecycle and status history</h3><ol className="transaction-timeline">
          {history.map((event, index) => (
            <li key={index} className={`transaction-timeline__item transaction-timeline__item--${transactionStatusClass(event.status)}`}><span className="transaction-timeline__mark" /><div><strong>{transactionStatusLabel(event.status)}</strong><p>{event.note}</p><time>{fmtDateTime(event.at)}</time></div></li>
          ))}
        </ol></section>
      </div>
    </Dialog>
  );
}

export default function TransactionMonitoring() {
  const { toast, reportError } = useApp();
  const detailIdRef = useRef(null);
  const [data, load] = usePageData(async () => {
    const filters = { ...sessionState.transactionFilters };
    const [allTransactions, allMerchants, providers] = await Promise.all([
      DataService.getTransactions(),
      DataService.getMerchants(),
      DataService.getProviderRecords(),
    ]);
    const filtered = await DataService.getTransactions(filters);
    const annotated = identifyDuplicateAttempts(allTransactions);
    const details = detailIdRef.current ? await loadTransactionDetails(detailIdRef.current, annotated) : null;
    return { allTransactions, allMerchants, providers, filtered, annotated, details, filters };
  });
  /** Re-renders the page, optionally with a transaction's details open. */
  const render = (detailId = null) => { detailIdRef.current = detailId; return load(); };

  useEffect(() => { render().catch(reportError('Failed to load transaction records')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const closeDetails = () => render().catch(reportError('Unable to close transaction details'));
  const openDetails = (id) => render(id).catch(reportError('Unable to load transaction details'));
  useEscape(Boolean(data?.details), closeDetails);

  const onFilter = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const next = Object.fromEntries(FILTER_KEYS.map((key) => [key, String(values.get(key) || '').trim()]));
    next.status = next.status || 'all';
    next.duplicatesOnly = form.elements.duplicatesOnly.checked;
    if (next.from && next.to && next.from > next.to) { toast('From date must be on or before the To date'); return; }
    if (next.amountMin && next.amountMax && Number(next.amountMin) > Number(next.amountMax)) { toast('Minimum amount cannot exceed maximum amount'); return; }
    sessionState.transactionFilters = next;
    render().catch(reportError('Unable to filter transactions'));
  };
  const onClear = () => {
    sessionState.transactionFilters = { ...DEFAULT_TRANSACTION_FILTERS };
    render().catch(reportError('Unable to reset transaction filters'));
  };
  const onExport = async () => {
    try {
      const transactions = await DataService.getTransactions(sessionState.transactionFilters);
      const annotated = identifyDuplicateAttempts(transactions);
      const headers = ['Transaction ID', 'Merchant', 'Provider', 'Payment method', 'Amount', 'Currency', 'Status', 'Created at', 'Order reference', 'Provider reference', 'Failure reason', 'Duplicate attempt'];
      const lines = [headers, ...annotated.map((transaction) => [
        transaction.id, transaction.merchantName, transaction.providerName, transaction.paymentMethod,
        transaction.amount, transaction.currency, transactionStatusLabel(transaction.status),
        transaction.createdAt, transaction.reference, transaction.providerReference,
        transaction.failureReason, transaction.duplicateDetected ? 'Yes' : 'No',
      ])];
      downloadCsv(`platform-transactions-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(lines));
      toast(`Exported ${nfIN.format(transactions.length)} transaction records`);
    } catch (err) {
      console.error(err); toast('Unable to export transaction report');
    }
  };

  if (!data) return <Skeleton />;
  const { allTransactions, allMerchants, providers, filtered, annotated, details, filters } = data;
  const filteredIds = new Set(filtered.map((transaction) => transaction.id));
  const visible = annotated.filter((transaction) => filteredIds.has(transaction.id));
  const failedCount = allTransactions.filter((transaction) => transaction.status === 'failed').length;
  const pendingCount = allTransactions.filter((transaction) => ['pending', 'processing'].includes(transaction.status)).length;
  const duplicateCount = annotated.filter((transaction) => transaction.duplicateDetected).length;
  const merchants = [...new Map(allMerchants.map((merchant) => [merchant.id, merchant])).values()];

  return (
    <>
      <header className="transaction-page-head">
        <div><p className="merchant-eyebrow">PAYMENT OPERATIONS</p><h1>Global Transaction Monitoring</h1><p>Search and investigate platform-wide payment activity, lifecycle events, and duplicate attempts.</p></div>
        <div className="transaction-page-actions"><span className="merchant-demo-note"><Icon name="alert" /> Live data · latest 1,000 matching transactions</span><button type="button" className="merchant-btn merchant-btn--primary" onClick={onExport}><Icon name="file" /> Export CSV</button></div>
      </header>
      <div className="merchant-summary transaction-summary">
        <SummaryCard icon="card" color="blue" label="Platform transactions" value={nfIN.format(allTransactions.length)} />
        <SummaryCard icon="excl" color="red" label="Failed transactions" value={nfIN.format(failedCount)} />
        <SummaryCard icon="clock" color="amber" label="Pending / processing" value={nfIN.format(pendingCount)} />
        <SummaryCard icon="copy" color="violet" label="Duplicate attempts" value={nfIN.format(duplicateCount)} />
      </div>
      <section className="card transaction-filters-panel">
        <header className="card__head"><div><h2><Icon name="search" className="h-ico h-ico--blue" />Find transactions</h2><p className="card__sub">Combine filters to narrow the platform transaction list.</p></div></header>
        <form id="transactionFilters" className="transaction-filters" onSubmit={onFilter}>
          <label>Transaction ID<input name="id" type="search" placeholder="Search transaction ID" defaultValue={filters.id} /></label>
          <label>Merchant<select name="merchantId" defaultValue={filters.merchantId}><option value="">All merchants</option>{merchants.map((merchant) => <option key={merchant.id} value={merchant.id}>{merchant.name}</option>)}</select></label>
          <label>Payment provider<select name="providerId" defaultValue={filters.providerId}><option value="">All providers</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}</select></label>
          <label>Status<select name="status" defaultValue={filters.status}><option value="all">All statuses</option>{TRANSACTION_STATUSES.map((status) => <option key={status} value={status}>{transactionStatusLabel(status)}</option>)}</select></label>
          <label>From date<input name="from" type="date" defaultValue={filters.from} /></label>
          <label>To date<input name="to" type="date" defaultValue={filters.to} /></label>
          <label>Minimum amount (BDT)<input name="amountMin" type="number" min="0" step="1" placeholder="No minimum" defaultValue={filters.amountMin} /></label>
          <label>Maximum amount (BDT)<input name="amountMax" type="number" min="0" step="1" placeholder="No maximum" defaultValue={filters.amountMax} /></label>
          <label className="transaction-duplicate-filter"><input name="duplicatesOnly" type="checkbox" defaultChecked={filters.duplicatesOnly} /> Show duplicate attempts only</label>
          <div className="transaction-filter-actions"><button type="submit" className="merchant-btn merchant-btn--primary">Apply filters</button><button type="button" className="merchant-btn" onClick={onClear}>Clear filters</button></div>
        </form>
      </section>
      <section className="card transaction-results-panel">
        <header className="card__head"><div><h2><Icon name="bars" className="h-ico h-ico--violet" />Platform transactions</h2><p className="card__sub">Showing {nfIN.format(visible.length)} of {nfIN.format(allTransactions.length)} transactions{filters.duplicatesOnly ? ' · duplicate attempts' : ''}.</p></div><span className="transaction-result-count">{nfIN.format(visible.length)} results</span></header>
        {visible.some((transaction) => transaction.duplicateDetected) && <div className="transaction-duplicate-notice"><Icon name="copy" /> Duplicate attempts are grouped by merchant, order reference, and amount. Review the lifecycle before taking action.</div>}
        <div className="merchant-table-wrap"><table className="merchant-table transaction-table"><thead><tr><th>Transaction ID</th><th>Merchant</th><th>Provider</th><th>Amount</th><th>Date</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {visible.length
            ? visible.map((transaction) => (
              <tr key={transaction.id} className={transaction.status === 'failed' ? 'transaction-row--failed' : ''}>
                <td data-label="Transaction"><div className="transaction-identity"><strong>{transaction.id}</strong>{transaction.duplicateDetected && <span className="transaction-duplicate-flag"><Icon name="copy" /> Duplicate attempt · {transaction.duplicateAttempts}</span>}</div></td>
                <td data-label="Merchant">{transaction.merchantName}</td>
                <td data-label="Provider"><span className="transaction-provider"><ProviderLogo code={transaction.providerName.toLowerCase()} />{transaction.providerName}</span></td>
                <td data-label="Amount">{money.format(transaction.amount)}</td>
                <td data-label="Date">{fmtDateTime(transaction.createdAt)}</td>
                <td data-label="Status"><TransactionStatus status={transaction.status} /></td>
                <td data-label="Actions"><button type="button" className="merchant-btn merchant-btn--subtle" onClick={() => openDetails(transaction.id)}>{transaction.status === 'failed' ? 'Investigate' : 'Details'}</button></td>
              </tr>
            ))
            : <EmptyRow colSpan={7}>No transactions match these filters.</EmptyRow>}
        </tbody></table></div>
      </section>
      {details && <TransactionDetailsDialog details={details} onClose={closeDetails} onOpen={openDetails} />}
    </>
  );
}
