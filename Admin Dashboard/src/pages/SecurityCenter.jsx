import { useEffect } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import EmptyRow from '../components/common/EmptyRow.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData } from '../hooks/usePageData.js';
import { sessionState } from '../state/sessionState.js';
import { capitalize, fmtDateTime, nfIN, timeAgo } from '../lib/format.js';
import { downloadCsv, toCsv } from '../lib/csv.js';
import { auditCategoryLabel } from '../lib/labels.js';

const CATEGORIES = ['all', 'authentication', 'merchant', 'provider', 'routing', 'refund', 'reconciliation', 'admin', 'security'];
const OUTCOMES = ['all', 'success', 'failure', 'denied'];
const showValue = (value) => JSON.stringify(value ?? '—');

function ChangeDetails({ changes }) {
  if (!changes?.length) return <span className="security-audit-no-change">No configuration change</span>;
  return (
    <details className="security-audit-details">
      <summary>View {changes.length} change{changes.length === 1 ? '' : 's'}</summary>
      <div className="security-audit-diff">
        {changes.map((change, index) => (
          <div key={index} className="security-audit-change">
            <strong>{change.field}</strong>
            <span><small>Previous</small><code>{showValue(change.previousValue)}</code></span>
            <span><small>Updated</small><code>{showValue(change.updatedValue)}</code></span>
          </div>
        ))}
      </div>
    </details>
  );
}

export default function SecurityCenter() {
  const { toast, reportError } = useApp();
  const [data, load] = usePageData(async () => {
    const filters = { ...sessionState.securityAuditFilters };
    return { ...(await DataService.getSecurityAuditLogs(filters)), filters };
  });

  useEffect(() => { load().catch(reportError('Failed to load security audit events')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onFilter = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const from = String(form.get('from') || '');
    const to = String(form.get('to') || '');
    if (from && to && from > to) {
      toast('Start date must be on or before end date');
      return;
    }
    sessionState.securityAuditFilters = {
      category: String(form.get('category') || 'all'),
      outcome: String(form.get('outcome') || 'all'),
      from, to, q: String(form.get('q') || '').trim(),
    };
    load().catch(reportError('Failed to filter security audit events'));
  };

  const onExport = async () => {
    try {
      const result = await DataService.getSecurityAuditLogs(sessionState.securityAuditFilters);
      const headers = ['Timestamp', 'Event Type', 'Category', 'Action', 'Actor', 'Actor ID', 'Target', 'Outcome', 'Source IP', 'Changes'];
      const lines = result.logs.map((entry) => [
        entry.createdAt, entry.eventType, entry.category, entry.action, entry.actorName, entry.actorId,
        entry.target, entry.outcome, entry.ipAddress,
        (entry.changes || []).map((change) => `${change.field}: ${showValue(change.previousValue)} -> ${showValue(change.updatedValue)}`).join('; '),
      ]);
      downloadCsv(`security-audit-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([headers, ...lines]), { attach: false });
      toast(`Exported ${result.logs.length} audit events`);
    } catch (error) {
      console.error(error);
      toast('Failed to export security audit events');
    }
  };

  if (!data) return <Skeleton />;
  const { logs, summary, total, demo, filters } = data;

  return (
    <>
      <header className="merchant-page-head security-center-head">
        <div><p className="merchant-eyebrow">COMPLIANCE · SECURITY</p><h1>Audit Logs &amp; Security Center</h1><p>Review administrative and authentication events, including prior and updated configuration values.</p></div>
        <div className="security-center-actions"><span className="merchant-demo-note"><Icon name="shield" /> {demo ? 'Demo workspace · sample and session events' : 'Security audit events'}</span><button type="button" className="merchant-btn merchant-btn--primary" onClick={onExport}><Icon name="file" /> Export CSV</button></div>
      </header>
      <div className="merchant-summary security-audit-summary">
        <SummaryCard icon="file" color="blue" label="Matching audit events" value={nfIN.format(total)} />
        <SummaryCard icon="pulse" color="green" label="Authentication events" value={nfIN.format(summary.authEvents)} />
        <SummaryCard icon="alert" color="red" label="Failed / denied events" value={nfIN.format(summary.failed)} />
        <SummaryCard icon="users" color="violet" label="Admin access changes" value={nfIN.format(summary.adminChanges)} />
      </div>
      <section className="card merchant-panel security-audit-panel">
        <header className="card__head"><div><h2><Icon name="shield" /> Security event ledger</h2><p className="card__sub">Append-only records with actor, timestamp, outcome, and before/after values where applicable.</p></div></header>
        <form className="security-audit-filters" id="securityAuditFilters" onSubmit={onFilter}>
          <label>Event category<select name="category" defaultValue={filters.category}>{CATEGORIES.map((category) => <option key={category} value={category}>{category === 'all' ? 'All categories' : auditCategoryLabel(category)}</option>)}</select></label>
          <label>Outcome<select name="outcome" defaultValue={filters.outcome}>{OUTCOMES.map((outcome) => <option key={outcome} value={outcome}>{outcome === 'all' ? 'All outcomes' : capitalize(outcome)}</option>)}</select></label>
          <label>From<input type="date" name="from" defaultValue={filters.from} /></label>
          <label>To<input type="date" name="to" defaultValue={filters.to} /></label>
          <label className="security-audit-search">Search<input type="search" name="q" defaultValue={filters.q} placeholder="Action, actor, target, ID" /></label>
          <button type="submit" className="merchant-btn"><Icon name="search" /> Apply filters</button>
        </form>
        <p className="security-audit-result-note">Showing {nfIN.format(logs.length)} of {nfIN.format(total)} matching records · timestamps shown in Asia/Dhaka · actor IP addresses are masked.</p>
        <div className="merchant-table-wrap security-audit-table-wrap"><table className="merchant-table security-audit-table"><thead><tr><th>Timestamp</th><th>Event</th><th>Actor</th><th>Target</th><th>Outcome</th><th>Previous / updated values</th><th>Source IP</th></tr></thead><tbody>
          {logs.length
            ? logs.map((entry, index) => (
              <tr key={entry.id || index}>
                <td data-label="Timestamp">{fmtDateTime(entry.createdAt)}<small>{timeAgo(entry.createdAt)}</small></td>
                <td data-label="Event"><span className={`security-audit-category security-audit-category--${entry.category}`}>{auditCategoryLabel(entry.category)}</span><strong className="security-audit-action">{entry.action}</strong><small>{entry.eventType}</small></td>
                <td data-label="Actor"><strong>{entry.actorName}</strong><small>{entry.actorId || '—'}</small></td>
                <td data-label="Target">{entry.target || '—'}</td>
                <td data-label="Outcome"><span className={`security-audit-outcome security-audit-outcome--${entry.outcome}`}>{entry.outcome}</span></td>
                <td data-label="Configuration"><ChangeDetails changes={entry.changes} /></td>
                <td data-label="Source IP">{entry.ipAddress || '—'}</td>
              </tr>
            ))
            : <EmptyRow colSpan={7}>No audit records match these filters.</EmptyRow>}
        </tbody></table></div>
        <p className="security-audit-safety-note">Secrets, passwords, MFA recovery material, authorization headers, and raw payment data must never be recorded. Production audit storage must be immutable and populated server-side.</p>
      </section>
    </>
  );
}
