import { useEffect, useRef } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import EmptyRow from '../components/common/EmptyRow.jsx';
import Dialog from '../components/common/Dialog.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData, useEscape } from '../hooks/usePageData.js';
import { sessionState } from '../state/sessionState.js';
import { fmtDateTime, money, nfIN } from '../lib/format.js';
import { RISK_TYPES, riskSeverityLabel, riskStatusLabel, riskTypeLabel } from '../lib/labels.js';

const REVIEW_STATUS = { investigate: 'investigating', resolve: 'resolved', dismiss: 'dismissed' };

function SeverityBadge({ severity }) {
  return <span className={`risk-severity-badge risk-severity-badge--${severity}`}>{riskSeverityLabel(severity)}</span>;
}
function RiskStatusBadge({ status }) {
  return <span className={`risk-status-badge risk-status-badge--${status}`}>{riskStatusLabel(status)}</span>;
}

function RiskDetailsDialog({ alert, onClose, onReview }) {
  const noteRef = useRef(null);
  const canTriage = alert.status === 'open' || alert.status === 'investigating';
  const review = (action) => onReview(alert.id, action, noteRef.current?.value.trim() || '');
  const openTransaction = () => {
    sessionState.transactionFilters = { ...sessionState.transactionFilters, id: alert.transactionId, duplicatesOnly: false };
  };
  return (
    <Dialog id="riskDetailsDialog" className="risk-details-dialog" backdropClassName="risk-dialog-backdrop" labelledBy="riskDetailsTitle" onClose={onClose}>
      <header className="merchant-profile-head"><div className="merchant-profile-identity"><span className="merchant-summary-icon merchant-summary-icon--red"><Icon name="alert" /></span><div><p className="merchant-eyebrow">RISK INVESTIGATION</p><h2 id="riskDetailsTitle">{alert.id}</h2><span className="merchant-profile-meta">{fmtDateTime(alert.createdAt)}</span></div></div><button type="button" className="merchant-icon-action" aria-label="Close risk alert details" onClick={onClose}><Icon name="x" /></button></header>
      <div className="merchant-profile-content risk-detail-content">
        <section className="merchant-detail-card"><div className="risk-detail-heading"><h3>{alert.title}</h3><SeverityBadge severity={alert.severity} /></div><p>{alert.summary}</p><dl className="merchant-details refund-detail-grid">
          <div><dt>Current status</dt><dd><RiskStatusBadge status={alert.status} /></dd></div>
          <div><dt>Merchant / account</dt><dd>{alert.merchantName}</dd></div>
          <div><dt>Transaction</dt><dd>{alert.transactionId || 'Not transaction-related'}</dd></div>
          <div><dt>Payment method</dt><dd>{alert.paymentMethod}</dd></div>
          <div><dt>Amount</dt><dd>{alert.amount ? money.format(alert.amount) : '—'}</dd></div>
        </dl></section>
        <section className="merchant-detail-card"><h3>Detection evidence</h3><ul className="risk-evidence-list">{alert.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul></section>
        <section className="merchant-detail-card"><h3>Suggested review</h3><p>{alert.recommendation}</p><p className="risk-footnote">This recommendation is informational. Confirm findings using trusted provider, transaction, or authentication records.</p></section>
        {alert.transactionId && <a className="merchant-btn merchant-btn--subtle risk-transaction-link" href="#transactions" onClick={openTransaction}>Open transaction monitoring <Icon name="arrow" /></a>}
        {alert.reviewHistory?.length > 0 && (
          <section className="merchant-detail-card"><h3>Review history</h3><ol className="transaction-timeline">
            {[...alert.reviewHistory].reverse().map((entry, index) => (
              <li key={index} className="transaction-timeline__item transaction-timeline__item--pending"><span className="transaction-timeline__mark" /><div><strong>{riskStatusLabel(entry.previousStatus)} → {riskStatusLabel(entry.status)}</strong><p>{entry.note || 'Status updated without an additional note.'}</p><time>{entry.actor} · {fmtDateTime(entry.at)}</time></div></li>
            ))}
          </ol></section>
        )}
        {canTriage && (
          <section className="risk-review-actions">
            <label htmlFor="riskReviewNote">Investigation note{alert.status === 'open' ? ' (required to dismiss)' : ''}<textarea id="riskReviewNote" ref={noteRef} rows={3} maxLength={500} placeholder="Record evidence reviewed or next steps" /><small>Do not enter passwords, credentials, full payment details, or raw provider payloads.</small></label>
            <div>
              {alert.status === 'open' && <button type="button" className="merchant-btn merchant-btn--primary" onClick={() => review('investigate')}><Icon name="pulse" /> Mark investigating</button>}
              <button type="button" className="merchant-btn merchant-btn--approve" onClick={() => review('resolve')}><Icon name="check" /> Resolve alert</button>
              <button type="button" className="merchant-btn merchant-btn--reject" onClick={() => review('dismiss')}><Icon name="x" /> Dismiss alert</button>
            </div>
          </section>
        )}
      </div>
    </Dialog>
  );
}

export default function RiskManagement() {
  const { toast, reportError, setRiskBadge, refresh } = useApp();
  const [data, load] = usePageData(async () => {
    const filters = { ...sessionState.riskFilters };
    const [allAlerts, alerts] = await Promise.all([
      DataService.getRiskAlerts(),
      DataService.getRiskAlerts(filters),
    ]);
    const activeAlerts = allAlerts.filter((alert) => alert.status === 'open' || alert.status === 'investigating');
    setRiskBadge(activeAlerts.length);
    const selected = sessionState.riskDetailId ? allAlerts.find((alert) => alert.id === sessionState.riskDetailId) : null;
    return { allAlerts, alerts, activeAlerts, selected, filters };
  });

  useEffect(() => { load().catch(reportError('Failed to load risk alerts')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const closeDetails = () => {
    sessionState.riskDetailId = null;
    load().catch(reportError('Unable to close risk alert details'));
  };
  useEscape(Boolean(data?.selected), closeDetails);

  const openDetails = (id) => {
    sessionState.riskDetailId = id;
    load().catch(reportError('Unable to load risk alert details'));
  };
  const onFilter = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    sessionState.riskFilters = {
      status: form.elements.status.value, severity: form.elements.severity.value,
      type: form.elements.type.value, q: form.elements.q.value.trim(),
    };
    sessionState.riskDetailId = null;
    load().catch(reportError('Unable to filter risk alerts'));
  };
  const onClear = () => {
    sessionState.riskFilters = { status: 'all', severity: 'all', type: 'all', q: '' };
    sessionState.riskDetailId = null;
    load().catch(reportError('Unable to clear risk filters'));
  };
  const onReview = async (id, action, note) => {
    const status = REVIEW_STATUS[action];
    try {
      await DataService.updateRiskAlert(id, status, note);
      toast(`Risk alert ${riskStatusLabel(status).toLowerCase()}`);
      refresh('risk');
      await load();
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to update risk alert');
    }
  };

  if (!data) return <Skeleton />;
  const { allAlerts, alerts, activeAlerts, selected, filters } = data;
  const stats = {
    active: activeAlerts.length,
    critical: activeAlerts.filter((alert) => alert.severity === 'critical').length,
    investigating: activeAlerts.filter((alert) => alert.status === 'investigating').length,
    closed: allAlerts.filter((alert) => alert.status === 'resolved' || alert.status === 'dismissed').length,
  };

  return (
    <>
      <header className="merchant-page-head risk-page-head">
        <div><p className="merchant-eyebrow">PAYMENT SECURITY</p><h1>Risk &amp; Fraud Monitoring</h1><p>Review suspicious transaction, merchant, and login activity. Alerts are investigation signals, not proof of fraud.</p></div>
        <span className="merchant-demo-note"><Icon name="alert" /> Live data · signals detected from recent transactions</span>
      </header>
      <div className="merchant-summary risk-summary">
        <SummaryCard icon="alert" color="red" label="Active alerts" value={nfIN.format(stats.active)} />
        <SummaryCard icon="excl" color="red" label="Critical priority" value={nfIN.format(stats.critical)} />
        <SummaryCard icon="clock" color="amber" label="Under investigation" value={nfIN.format(stats.investigating)} />
        <SummaryCard icon="check" color="green" label="Closed alerts" value={nfIN.format(stats.closed)} />
      </div>
      <section className="risk-signal-grid" aria-label="Monitored risk signals">
        {RISK_TYPES.map(([type, label, description]) => (
          <article key={type} className="card risk-signal-card"><div><span className="risk-signal-count">{nfIN.format(activeAlerts.filter((alert) => alert.type === type).length)}</span><small>active alerts</small></div><h2>{label}</h2><p>{description}</p></article>
        ))}
      </section>
      <section className="card risk-alerts-panel">
        <header className="card__head"><div><h2><Icon name="alert" className="h-ico h-ico--red" />Flagged activity</h2><p className="card__sub">Review alert evidence and record an investigation outcome.</p></div></header>
        <form id="riskFilters" className="risk-filters" onSubmit={onFilter}>
          <label>Status<select name="status" defaultValue={filters.status}><option value="all">All statuses</option>{['open', 'investigating', 'resolved', 'dismissed'].map((status) => <option key={status} value={status}>{riskStatusLabel(status)}</option>)}</select></label>
          <label>Severity<select name="severity" defaultValue={filters.severity}><option value="all">All priorities</option>{['critical', 'high', 'medium', 'low'].map((severity) => <option key={severity} value={severity}>{riskSeverityLabel(severity)}</option>)}</select></label>
          <label>Signal<select name="type" defaultValue={filters.type}><option value="all">All signals</option>{RISK_TYPES.map(([type, label]) => <option key={type} value={type}>{label}</option>)}</select></label>
          <label>Search<input type="search" name="q" defaultValue={filters.q} placeholder="Alert, merchant, transaction..." /></label>
          <div className="risk-filter-actions"><button type="submit" className="merchant-btn merchant-btn--primary">Apply filters</button><button type="button" className="merchant-btn" onClick={onClear}>Clear</button></div>
        </form>
        <div className="merchant-table-wrap risk-table-wrap"><table className="merchant-table risk-alert-table"><thead><tr><th>Alert</th><th>Signal</th><th>Severity</th><th>Merchant / account</th><th>Transaction</th><th>Amount</th><th>Status</th><th>Review</th></tr></thead><tbody>
          {alerts.length
            ? alerts.map((alert) => (
              <tr key={alert.id} className={alert.severity === 'critical' ? 'risk-row--critical' : ''}>
                <td data-label="Alert"><strong>{alert.id}</strong><small>{fmtDateTime(alert.createdAt)}</small></td>
                <td data-label="Signal">{riskTypeLabel(alert.type)}</td>
                <td data-label="Severity"><SeverityBadge severity={alert.severity} /></td>
                <td data-label="Merchant">{alert.merchantName}</td>
                <td data-label="Transaction">{alert.transactionId || '—'}</td>
                <td data-label="Amount">{alert.amount ? money.format(alert.amount) : '—'}</td>
                <td data-label="Status"><RiskStatusBadge status={alert.status} /></td>
                <td data-label="Review"><button type="button" className="merchant-btn merchant-btn--subtle" onClick={() => openDetails(alert.id)}>{alert.status === 'open' ? 'Review' : 'Details'}</button></td>
              </tr>
            ))
            : <EmptyRow colSpan={8}>No flagged activity matches these filters.</EmptyRow>}
        </tbody></table></div>
        <p className="risk-footnote">Risk flags are review signals. Duplicate-payment indicators must be checked against provider settlement records before action; alerts never block payments or accounts automatically.</p>
      </section>
      {selected && <RiskDetailsDialog alert={selected} onClose={closeDetails} onReview={onReview} />}
    </>
  );
}
