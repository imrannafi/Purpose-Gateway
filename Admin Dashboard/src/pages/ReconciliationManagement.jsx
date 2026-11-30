import { useEffect } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import EmptyRow from '../components/common/EmptyRow.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData } from '../hooks/usePageData.js';
import { sessionState } from '../state/sessionState.js';
import { fmtDateTime, money, nfIN } from '../lib/format.js';
import { downloadCsv, parseReconciliationCsv, toCsv } from '../lib/csv.js';
import { reconciliationExceptionLabel, reconciliationStatusLabel } from '../lib/labels.js';

const EXCEPTION_TYPES = ['matched', 'missing_internal', 'missing_provider', 'amount_mismatch', 'duplicate'];

function ReviewCell({ row, batchId, onReview }) {
  if (row.exceptionType === 'matched') return <span className="reconciliation-review-badge reconciliation-review-badge--reviewed">Matched</span>;
  if (row.reviewStatus === 'reviewed') {
    return (
      <>
        <span className="reconciliation-review-badge reconciliation-review-badge--reviewed">Reviewed</span>
        {row.review && <small className="reconciliation-review-note">{row.review.actor} · {fmtDateTime(row.review.at)}{row.review.note && <><br />{row.review.note}</>}</small>}
      </>
    );
  }
  return <button type="button" className="merchant-btn merchant-btn--subtle" onClick={() => onReview(batchId, row.id)}>Mark reviewed</button>;
}

export default function ReconciliationManagement() {
  const { toast, reportError } = useApp();
  const [data, load] = usePageData(async () => {
    const filters = { ...sessionState.reconciliationFilters };
    const [reconciliation, providers] = await Promise.all([
      DataService.getReconciliationData(filters),
      DataService.getProviderRecords(),
    ]);
    return { ...reconciliation, providers, filters };
  });

  useEffect(() => { load().catch(reportError('Failed to load reconciliation data')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onBatchChange = (event) => {
    sessionState.reconciliationFilters.batchId = event.target.value;
    load().catch(reportError('Unable to load reconciliation batch'));
  };
  const onFilter = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    sessionState.reconciliationFilters = {
      ...sessionState.reconciliationFilters, batchId: form.elements.batchId.value,
      exceptionType: form.elements.exceptionType.value,
      reviewStatus: form.elements.reviewStatus.value, q: form.elements.q.value.trim(),
    };
    load().catch(reportError('Unable to filter reconciliation records'));
  };
  const onClear = () => {
    sessionState.reconciliationFilters = { batchId: sessionState.reconciliationFilters.batchId, exceptionType: 'all', reviewStatus: 'all', q: '' };
    load().catch(reportError('Unable to clear reconciliation filters'));
  };
  const onImport = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const file = form.elements.statement.files[0];
    if (!file) { toast('Select a provider CSV statement'); return; }
    if (!/\.csv$/i.test(file.name) || (file.type && !['text/csv', 'application/vnd.ms-excel', 'application/csv'].includes(file.type))) {
      toast('Upload a CSV statement file');
      return;
    }
    if (file.size > 5 * 1024 * 1024) { toast('Statement file must be 5 MB or smaller'); return; }
    try {
      const records = parseReconciliationCsv(await file.text());
      const batch = await DataService.importReconciliationStatement(form.elements.providerId.value, file, records);
      sessionState.reconciliationFilters = { batchId: batch.id, exceptionType: 'all', reviewStatus: 'all', q: '' };
      await load();
      toast(`Imported ${nfIN.format(batch.recordCount)} rows; ${nfIN.format(batch.exceptionCount)} exceptions found`);
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to import provider statement');
    }
  };
  const onTemplate = () => {
    const template = toCsv([
      ['provider_reference', 'transaction_id', 'amount', 'currency', 'status', 'settled_at'],
      ['PROVIDER-REFERENCE-001', 'TXN-EXAMPLE-001', '100.00', 'BDT', 'settled', '2026-11-24T12:00:00Z'],
    ]);
    downloadCsv('provider-reconciliation-template.csv', template);
  };
  const onReport = async () => {
    try {
      const report = await DataService.getReconciliationData(sessionState.reconciliationFilters);
      const batch = report.selectedBatch;
      if (!batch) throw new Error('Select an imported statement before generating a report');
      const headers = ['Batch ID', 'Provider', 'Imported at', 'Source', 'Provider reference', 'Transaction ID', 'Provider amount (BDT)', 'Internal amount (BDT)', 'Provider status', 'Match result', 'Review status'];
      const lines = [headers, ...report.rows.map((row) => [
        batch.id, batch.providerName, batch.importedAt, row.source, row.providerReference, row.transactionId,
        row.source === 'provider' ? row.amount : '', row.internalTransaction?.amount ?? '',
        row.providerStatus, reconciliationExceptionLabel(row.exceptionType), row.reviewStatus,
      ])];
      downloadCsv(`${batch.id.toLowerCase()}-reconciliation-report.csv`, toCsv(lines));
      toast(`Generated reconciliation report for ${nfIN.format(report.rows.length)} rows`);
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to generate reconciliation report');
    }
  };
  const onReview = async (batchId, recordId) => {
    try {
      await DataService.reviewReconciliationRecord(batchId, recordId);
      await load();
      toast('Reconciliation exception marked reviewed');
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to update reconciliation review');
    }
  };

  if (!data) return <Skeleton />;
  const { batches, selectedBatch, rows, summary, providers, filters } = data;
  const filteredSummary = rows.reduce((result, row) => {
    result.records += 1;
    if (row.exceptionType === 'matched') result.matched += 1;
    else {
      result.exceptions += 1;
      if (row.reviewStatus !== 'reviewed') result.pendingReview += 1;
    }
    return result;
  }, { records: 0, matched: 0, exceptions: 0, pendingReview: 0 });

  return (
    <>
      <header className="provider-page-head reconciliation-page-head">
        <div><p className="merchant-eyebrow">FINANCIAL OPERATIONS · HIGH PRIORITY</p><h1>Reconciliation Management</h1><p>Import provider statements, match records against the internal transaction ledger, and resolve exceptions.</p></div>
        <div className="reconciliation-page-actions"><span className="merchant-demo-note"><Icon name="alert" /> Demo workspace · sample ledger</span><button type="button" className="merchant-btn merchant-btn--primary" disabled={!selectedBatch} onClick={onReport}><Icon name="file" /> Generate report</button></div>
      </header>
      <div className="merchant-summary reconciliation-summary">
        <SummaryCard icon="file" color="blue" label="Statement batches" value={nfIN.format(summary.batches)} />
        <SummaryCard icon="bars" color="violet" label="Provider records" value={nfIN.format(summary.providerRecords)} />
        <SummaryCard icon="check" color="green" label="Matched records" value={nfIN.format(summary.matched)} />
        <SummaryCard icon="alert" color="red" label="Exceptions to review" value={nfIN.format(summary.pendingReview)} />
      </div>
      <section className="card reconciliation-import-panel">
        <header className="card__head"><div><h2><Icon name="file" className="h-ico h-ico--blue" />Import provider statement</h2><p className="card__sub">Upload a CSV with provider_reference or transaction_id, amount, and optional currency, status, settled_at columns.</p></div><button type="button" className="merchant-btn" onClick={onTemplate}><Icon name="file" /> Download CSV template</button></header>
        <form id="reconciliationImportForm" className="reconciliation-import-form" onSubmit={onImport}>
          <label>Payment provider<select name="providerId" required defaultValue=""><option value="">Select provider</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}</select></label>
          <label className="reconciliation-file-field">Provider CSV statement<input name="statement" type="file" accept=".csv,text/csv" required /><small>CSV only · maximum 5 MB and 5,000 transaction rows</small></label>
          <button type="submit" className="merchant-btn merchant-btn--primary"><Icon name="plus" /> Import &amp; reconcile</button>
        </form>
        <p className="reconciliation-safety-note">Imported statements in this demo stay in memory and are cleared on reload. Real provider files must be uploaded over an authenticated, encrypted backend workflow and stored with access controls.</p>
      </section>
      <section className="card reconciliation-results-panel">
        <header className="card__head"><div><h2><Icon name="bars" className="h-ico h-ico--violet" />Statement comparison</h2><p className="card__sub">{selectedBatch ? `Comparing ${selectedBatch.filename} from ${selectedBatch.providerName}.` : 'Import a provider statement to start reconciliation.'}</p></div>
          {selectedBatch && <span className={`reconciliation-batch-status reconciliation-batch-status--${selectedBatch.status}`}>{reconciliationStatusLabel(selectedBatch.status)}</span>}
        </header>
        {selectedBatch && (
          <div className="reconciliation-batch-meta">
            <span><strong>Batch:</strong> {selectedBatch.id}</span>
            <span><strong>Imported:</strong> {fmtDateTime(selectedBatch.importedAt)}</span>
            <span><strong>Statement rows:</strong> {nfIN.format(selectedBatch.recordCount)}</span>
            <span><strong>Matched:</strong> {nfIN.format(selectedBatch.matchedCount)}</span>
            <span><strong>Exceptions:</strong> {nfIN.format(selectedBatch.exceptionCount)}</span>
          </div>
        )}
        <form id="reconciliationFilters" className="reconciliation-filters" onSubmit={onFilter}>
          <label>Statement batch<select name="batchId" defaultValue={selectedBatch?.id} onChange={onBatchChange}>{batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.id} · {batch.providerName} · {reconciliationStatusLabel(batch.status)}</option>)}</select></label>
          <label>Match result<select name="exceptionType" defaultValue={filters.exceptionType}><option value="all">All results</option>{EXCEPTION_TYPES.map((type) => <option key={type} value={type}>{reconciliationExceptionLabel(type)}</option>)}</select></label>
          <label>Review status<select name="reviewStatus" defaultValue={filters.reviewStatus}><option value="all">All review states</option><option value="open">Needs review</option><option value="reviewed">Reviewed</option></select></label>
          <label>Search<input type="search" name="q" defaultValue={filters.q} placeholder="Reference or transaction ID" /></label>
          <div className="reconciliation-filter-actions"><button type="submit" className="merchant-btn merchant-btn--primary">Apply filters</button><button type="button" className="merchant-btn" onClick={onClear}>Clear</button></div>
        </form>
        <div className="reconciliation-filter-summary">Showing {nfIN.format(filteredSummary.records)} rows · {nfIN.format(filteredSummary.matched)} matched · {nfIN.format(filteredSummary.exceptions)} exceptions · {nfIN.format(filteredSummary.pendingReview)} awaiting review</div>
        <div className="merchant-table-wrap reconciliation-table-wrap"><table className="merchant-table reconciliation-table"><thead><tr><th>Source</th><th>Provider reference</th><th>Transaction</th><th>Provider amount</th><th>Internal amount</th><th>Provider status</th><th>Match result</th><th>Review status</th></tr></thead><tbody>
          {rows.length
            ? rows.map((row) => (
              <tr key={row.id} className={row.exceptionType === 'matched' ? '' : `reconciliation-row--${row.exceptionType}`}>
                <td data-label="Source">{row.source === 'provider' ? 'Provider statement' : 'Internal ledger'}<small>{row.id}</small></td>
                <td data-label="Provider reference">{row.providerReference || '—'}</td>
                <td data-label="Transaction">{row.transactionId || '—'}</td>
                <td data-label="Provider amount">{row.source === 'provider' ? money.format(row.amount) : '—'}</td>
                <td data-label="Internal amount">{row.internalTransaction ? money.format(row.internalTransaction.amount) : '—'}</td>
                <td data-label="Provider status">{row.providerStatus || '—'}</td>
                <td data-label="Match result"><span className={`reconciliation-result reconciliation-result--${row.exceptionType}`}>{reconciliationExceptionLabel(row.exceptionType)}</span></td>
                <td data-label="Review"><ReviewCell row={row} batchId={selectedBatch?.id} onReview={onReview} /></td>
              </tr>
            ))
            : <EmptyRow colSpan={8}>No reconciliation rows match these filters.</EmptyRow>}
        </tbody></table></div>
        <p className="reconciliation-safety-note">Automatic matching uses provider reference or transaction ID. Amount differences, duplicate provider references, provider-only rows, and successful internal payments absent from the statement require human review. Matching is not proof of settlement.</p>
      </section>
    </>
  );
}
