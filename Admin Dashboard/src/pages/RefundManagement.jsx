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
import { disputeStatusLabel, refundStatusClass, refundStatusLabel } from '../lib/labels.js';

const REFUND_STATUSES = ['requested', 'approved', 'processing', 'failed', 'completed', 'rejected'];
const DISPUTE_FILTERS = ['open', 'under_review', 'resolved', 'none'];
const ACTION_MESSAGES = { approve: 'approved', reject: 'rejected', process: 'submitted for processing', complete: 'marked completed', fail: 'marked failed' };

const historyTone = (action) => {
  const text = action.toLowerCase();
  return text.includes('failed') || text.includes('rejected') ? 'rejected' : text.includes('completed') ? 'active' : 'pending';
};

function RefundStatus({ status }) {
  return <span className={`merchant-status transaction-status--${refundStatusClass(status)}`}>{refundStatusLabel(status)}</span>;
}
function DisputeBadge({ status }) {
  return <span className={`refund-dispute-badge refund-dispute-badge--${status}`}>{disputeStatusLabel(status)}</span>;
}

function RefundDetailsDialog({ refund, onClose, onDecision, onNote, onDispute }) {
  const decisionNoteRef = useRef(null);
  const history = [...refund.history].sort((a, b) => new Date(a.at) - new Date(b.at));
  const decide = (action) => onDecision(refund.id, action, decisionNoteRef.current?.value.trim() || '');
  let actions = null;
  if (refund.status === 'requested') {
    actions = (
      <>
        <button type="button" className="merchant-btn merchant-btn--approve" onClick={() => decide('approve')}><Icon name="check" /> Approve refund</button>
        <button type="button" className="merchant-btn merchant-btn--reject" onClick={() => decide('reject')}><Icon name="x" /> Reject refund</button>
      </>
    );
  } else if (refund.status === 'approved' || refund.status === 'failed') {
    actions = <button type="button" className="merchant-btn merchant-btn--primary" onClick={() => decide('process')}><Icon name="pulse" /> {refund.status === 'failed' ? 'Retry refund' : 'Submit for processing'}</button>;
  } else if (refund.status === 'processing') {
    actions = (
      <>
        <button type="button" className="merchant-btn merchant-btn--approve" onClick={() => decide('complete')}><Icon name="check" /> Mark completed</button>
        <button type="button" className="merchant-btn merchant-btn--reject" onClick={() => decide('fail')}><Icon name="excl" /> Mark failed</button>
      </>
    );
  }

  return (
    <Dialog id="refundDetailsDialog" className="refund-details-dialog" backdropClassName="refund-dialog-backdrop" labelledBy="refundDetailsTitle" onClose={onClose}>
      <header className="merchant-profile-head"><div className="merchant-profile-identity"><span className="merchant-summary-icon merchant-summary-icon--violet"><Icon name="clipboard" /></span><div><p className="merchant-eyebrow">REFUND REVIEW</p><h2 id="refundDetailsTitle">{refund.id}</h2><span className="merchant-profile-meta">{refund.transactionId} · {fmtDateTime(refund.requestedAt)}</span></div></div><button type="button" className="merchant-icon-action" aria-label="Close refund details" onClick={onClose}><Icon name="x" /></button></header>
      <div className="merchant-profile-content refund-detail-content">
        <section className="merchant-detail-card"><h3>Request details</h3><dl className="merchant-details refund-detail-grid">
          <div><dt>Status</dt><dd><RefundStatus status={refund.status} /></dd></div>
          <div><dt>Amount</dt><dd>{money.format(refund.amount)} {refund.currency}</dd></div>
          <div><dt>Merchant</dt><dd>{refund.merchantName}</dd></div>
          <div><dt>Provider</dt><dd>{refund.providerName}</dd></div>
          <div><dt>Customer</dt><dd>{refund.customer}</dd></div>
          <div><dt>Reason</dt><dd>{refund.reason}</dd></div>
        </dl></section>
        <section className="merchant-detail-card refund-dispute-card"><header><h3>Customer dispute</h3><DisputeBadge status={refund.dispute.status} /></header>
          <p>{refund.dispute.reason || 'No dispute has been reported for this refund.'}</p>
          <form className="refund-dispute-form" onSubmit={(event) => onDispute(event, refund.id)}>
            <label>Update dispute status<select name="disputeStatus" defaultValue={refund.dispute.status}>{['none', 'open', 'under_review', 'resolved'].map((status) => <option key={status} value={status}>{disputeStatusLabel(status)}</option>)}</select></label>
            <label>Investigation update<textarea name="disputeNote" rows={2} maxLength={500} placeholder="Add findings or resolution details" /></label>
            <button type="submit" className="merchant-btn">Save dispute update</button>
          </form>
        </section>
        <section className="merchant-detail-card"><h3>Investigation notes</h3>
          {refund.notes.length
            ? <ul className="refund-note-list">{refund.notes.map((note, index) => <li key={index}><p>{note.text}</p><small>{note.actor} · {fmtDateTime(note.at)}</small></li>)}</ul>
            : <p className="refund-empty-note">No investigation notes have been added.</p>}
          <form className="refund-note-form" onSubmit={(event) => onNote(event, refund.id)}><label htmlFor="refundNoteInput">Add investigation note</label><textarea id="refundNoteInput" name="note" rows={3} maxLength={1000} required placeholder="Record review findings or next steps" /><button type="submit" className="merchant-btn merchant-btn--primary">Add note</button></form>
        </section>
        {actions && (
          <section className="refund-review-actions"><label htmlFor="refundDecisionNote">Decision note{refund.status === 'requested' ? ' (required for rejection)' : ''}</label><textarea id="refundDecisionNote" ref={decisionNoteRef} rows={2} maxLength={500} placeholder="Add a reason or processing update" /><div>{actions}</div></section>
        )}
        <section className="merchant-detail-card transaction-history-card"><h3>Refund history</h3><ol className="transaction-timeline">
          {history.map((entry, index) => (
            <li key={index} className={`transaction-timeline__item transaction-timeline__item--${historyTone(entry.action)}`}><span className="transaction-timeline__mark" /><div><strong>{entry.action}</strong><p>{entry.note}</p><time>{entry.actor} · {fmtDateTime(entry.at)}</time></div></li>
          ))}
        </ol></section>
      </div>
    </Dialog>
  );
}

export default function RefundManagement() {
  const { toast, reportError } = useApp();
  const [data, load] = usePageData(async () => {
    const filters = { ...sessionState.refundFilters };
    const [refunds, audit] = await Promise.all([
      DataService.getRefunds(filters),
      DataService.getRefundAudit(30),
    ]);
    const allRefunds = await DataService.getRefunds();
    const detailId = sessionState.refundDetailId;
    const selected = detailId ? refunds.find((refund) => refund.id === detailId) || allRefunds.find((refund) => refund.id === detailId) : null;
    return { refunds, audit, allRefunds, selected, filters };
  });

  useEffect(() => { load().catch(reportError('Failed to load refund and dispute data')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const closeDetails = () => {
    sessionState.refundDetailId = null;
    load().catch(reportError('Unable to close refund details'));
  };
  useEscape(Boolean(data?.selected), closeDetails);

  const openDetails = (id) => {
    sessionState.refundDetailId = id;
    load().catch(reportError('Unable to load refund details'));
  };
  const onFilter = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    sessionState.refundFilters = { status: form.elements.status.value, disputeStatus: form.elements.disputeStatus.value, q: form.elements.q.value.trim() };
    sessionState.refundDetailId = null;
    load().catch(reportError('Unable to filter refund requests'));
  };
  const onClear = () => {
    sessionState.refundFilters = { status: 'all', disputeStatus: 'all', q: '' };
    sessionState.refundDetailId = null;
    load().catch(reportError('Unable to clear refund filters'));
  };
  const saveInvestigation = async (event, save, message) => {
    event.preventDefault();
    try {
      await save(event.currentTarget);
      toast(message);
      await load();
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to save refund investigation');
    }
  };
  const onNote = (event, id) => saveInvestigation(event, (form) => DataService.addRefundNote(id, form.elements.note.value), 'Investigation note added to refund audit');
  const onDispute = (event, id) => saveInvestigation(event, (form) => DataService.updateRefundDispute(id, form.elements.disputeStatus.value, form.elements.disputeNote.value), 'Dispute status updated');
  const onDecision = async (id, action, note) => {
    try {
      await DataService.updateRefund(id, action, note);
      toast(`Refund ${ACTION_MESSAGES[action]}`);
      await load();
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to update refund status');
    }
  };

  if (!data) return <Skeleton />;
  const { refunds, audit, allRefunds, selected, filters } = data;
  const stats = allRefunds.reduce((result, refund) => {
    result.total += 1;
    result[refund.status] = (result[refund.status] || 0) + 1;
    if (refund.status === 'requested') result.amount += refund.amount;
    if (refund.dispute.status === 'open' || refund.dispute.status === 'under_review') result.disputes += 1;
    return result;
  }, { total: 0, amount: 0, disputes: 0 });

  return (
    <>
      <header className="provider-page-head refund-page-head">
        <div><p className="merchant-eyebrow">PAYMENT OPERATIONS</p><h1>Refund &amp; Dispute Management</h1><p>Review refund requests, monitor provider processing, investigate disputes, and maintain an auditable history.</p></div>
        <span className="merchant-demo-note"><Icon name="alert" /> Live data · refunds from all merchants</span>
      </header>
      <div className="merchant-summary refund-summary">
        <SummaryCard icon="clipboard" color="blue" label="Refund requests" value={nfIN.format(stats.total)} />
        <SummaryCard icon="clock" color="amber" label="Awaiting review" value={nfIN.format(stats.requested || 0)} />
        <SummaryCard icon="excl" color="red" label="Failed refunds" value={nfIN.format(stats.failed || 0)} />
        <SummaryCard icon="dollar" color="violet" label="Refund value under review" value={money.format(stats.amount)} />
        <SummaryCard icon="alert" color="red" label="Active disputes" value={nfIN.format(stats.disputes)} />
      </div>
      <section className="card refund-requests-panel">
        <header className="card__head"><div><h2><Icon name="clipboard" className="h-ico h-ico--blue" />Refund requests</h2><p className="card__sub">Review reasons and follow each request through provider processing.</p></div></header>
        <form id="refundFilters" className="refund-filters" onSubmit={onFilter}>
          <label>Refund status<select name="status" defaultValue={filters.status}><option value="all">All statuses</option>{REFUND_STATUSES.map((status) => <option key={status} value={status}>{refundStatusLabel(status)}</option>)}</select></label>
          <label>Dispute status<select name="disputeStatus" defaultValue={filters.disputeStatus}><option value="all">All disputes</option>{DISPUTE_FILTERS.map((status) => <option key={status} value={status}>{disputeStatusLabel(status)}</option>)}</select></label>
          <label>Search<input type="search" name="q" defaultValue={filters.q} placeholder="Refund, transaction, merchant..." /></label>
          <div className="refund-filter-actions"><button type="submit" className="merchant-btn merchant-btn--primary">Apply filters</button><button type="button" className="merchant-btn" onClick={onClear}>Clear</button></div>
        </form>
        <div className="merchant-table-wrap refund-table-wrap"><table className="merchant-table refund-table"><thead><tr><th>Refund</th><th>Transaction</th><th>Merchant</th><th>Customer</th><th>Provider</th><th>Amount</th><th>Reason</th><th>Status</th><th>Dispute</th><th>Action</th></tr></thead><tbody>
          {refunds.length
            ? refunds.map((refund) => (
              <tr key={refund.id} className={refund.status === 'failed' ? 'refund-row--failed' : ''}>
                <td data-label="Refund"><strong>{refund.id}</strong><small>{fmtDateTime(refund.requestedAt)}</small></td>
                <td data-label="Transaction">{refund.transactionId}</td>
                <td data-label="Merchant">{refund.merchantName}</td>
                <td data-label="Customer">{refund.customer}</td>
                <td data-label="Provider">{refund.providerName}</td>
                <td data-label="Amount">{money.format(refund.amount)}</td>
                <td data-label="Reason">{refund.reason}</td>
                <td data-label="Status"><RefundStatus status={refund.status} /></td>
                <td data-label="Dispute"><DisputeBadge status={refund.dispute.status} /></td>
                <td data-label="Action"><button type="button" className="merchant-btn merchant-btn--subtle" onClick={() => openDetails(refund.id)}>{refund.status === 'requested' ? 'Review' : 'Details'}</button></td>
              </tr>
            ))
            : <EmptyRow colSpan={10}>No refund requests match these filters.</EmptyRow>}
        </tbody></table></div>
      </section>
      <section className="card refund-audit-panel">
        <header className="card__head"><div><h2><Icon name="shield" className="h-ico h-ico--violet" />Refund audit history</h2><p className="card__sub">Recent decisions, provider updates, dispute actions, and investigation notes.</p></div></header>
        <div className="merchant-table-wrap refund-table-wrap"><table className="merchant-table refund-audit-table"><thead><tr><th>Time</th><th>Refund</th><th>Transaction</th><th>Action</th><th>Performed by</th><th>Audit record</th></tr></thead><tbody>
          {audit.length
            ? audit.map((entry, index) => (
              <tr key={index}>
                <td data-label="Time">{fmtDateTime(entry.at)}</td>
                <td data-label="Refund">{entry.refundId}</td>
                <td data-label="Transaction">{entry.transactionId}</td>
                <td data-label="Action">{entry.action}</td>
                <td data-label="Performed by">{entry.actor}</td>
                <td data-label="Record">{entry.note}</td>
              </tr>
            ))
            : <EmptyRow colSpan={6}>No refund audit records.</EmptyRow>}
        </tbody></table></div>
      </section>
      {selected && <RefundDetailsDialog refund={selected} onClose={closeDetails} onDecision={onDecision} onNote={onNote} onDispute={onDispute} />}
    </>
  );
}
