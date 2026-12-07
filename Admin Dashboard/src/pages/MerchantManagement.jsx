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
import { integrationLabel, merchantStatusLabel, verificationLabel } from '../lib/labels.js';

const PERMISSION_OPTIONS = [
  ['view_transactions', 'View transactions', 'See payment records and transaction details.'],
  ['accept_payments', 'Accept payments', 'Allow payment processing for this merchant.'],
  ['issue_refunds', 'Issue refunds', 'Allow refund requests through the merchant account.'],
  ['manage_webhooks', 'Manage integrations', 'Manage webhook and API integration settings.'],
];
const VERIFY_FIRST = 'Verify business information before approval';

function MerchantIdentity({ merchant, pending = false }) {
  return (
    <div className="merchant-identity">
      <span className={`merchant-avatar${pending ? ' merchant-avatar--pending' : ''}`}>{merchant.name.slice(0, 1)}</span>
      <span><strong>{merchant.name}</strong><small>{merchant.id}</small></span>
    </div>
  );
}

function MerchantProfileDialog({ merchant, onAction, onSubmit, onClose }) {
  const verified = merchant.verificationStatus === 'verified';
  return (
    <Dialog id="merchantProfileDialog" labelledBy="merchantProfileTitle" onClose={onClose}>
      <header className="merchant-profile-head">
        <div className="merchant-profile-identity"><span className="merchant-avatar merchant-avatar--large">{merchant.name.slice(0, 1)}</span><div><p className="merchant-eyebrow">MERCHANT PROFILE · {merchant.id}</p><h2 id="merchantProfileTitle">{merchant.name}</h2><span className="merchant-profile-meta">{merchant.category} · Joined {merchant.joinedAt}</span></div></div>
        <button type="button" className="merchant-icon-action" aria-label="Close merchant profile" onClick={onClose}><Icon name="x" /></button>
      </header>
      <div className="merchant-profile-content">
        {merchant.applicationStatus === 'pending' && <div className="merchant-review-banner"><Icon name="alert" /> Application is awaiting review. Confirm the business details and verification status before making a decision.</div>}
        <div className="merchant-profile-grid">
          <article className="merchant-detail-card"><h3>Business information</h3><dl className="merchant-details">
            <div><dt>Business owner</dt><dd>{merchant.owner}</dd></div><div><dt>Contact email</dt><dd>{merchant.email}</dd></div>
            <div><dt>Phone</dt><dd>{merchant.phone}</dd></div><div><dt>Registration ID</dt><dd>{merchant.businessId}</dd></div>
            <div><dt>Business verification</dt><dd><span className={`merchant-status merchant-status--${verified ? 'active' : 'pending'}`}>{verificationLabel(merchant.verificationStatus)}</span></dd></div>
            <div><dt>Account status</dt><dd><span className={`merchant-status merchant-status--${merchant.status}`}>{merchantStatusLabel(merchant.status)}</span></dd></div>
          </dl><div className="merchant-profile-actions">
            {!verified && <button type="button" className="merchant-btn merchant-btn--approve" onClick={() => onAction('verify', merchant.id)}>Mark business verified</button>}
            {merchant.applicationStatus === 'pending' && (
              <>
                <button type="button" className="merchant-btn merchant-btn--approve" disabled={!verified} title={!verified ? VERIFY_FIRST : undefined} onClick={() => onAction('approve', merchant.id)}>Approve application</button>
                <button type="button" className="merchant-btn merchant-btn--reject" onClick={() => onAction('reject', merchant.id)}>Reject application</button>
              </>
            )}
            {merchant.status === 'active'
              ? <button type="button" className="merchant-btn merchant-btn--reject" onClick={() => onAction('toggle-status', merchant.id)}>Suspend account</button>
              : merchant.status === 'suspended' && <button type="button" className="merchant-btn merchant-btn--approve" onClick={() => onAction('toggle-status', merchant.id)}>Activate account</button>}
          </div></article>
          <article className="merchant-detail-card"><h3>Payment performance</h3><div className="merchant-performance">
            <div><small>Transactions</small><strong>{nfIN.format(merchant.performance.transactions)}</strong></div>
            <div><small>Transaction volume</small><strong>{money.format(merchant.performance.volume)}</strong></div>
            <div><small>Success rate</small><strong>{merchant.performance.successRate}%</strong></div>
          </div><div className="merchant-integration"><span><small>Integration status</small><strong>{integrationLabel(merchant.integrationStatus)}</strong></span><i className={`merchant-integration-dot merchant-integration-dot--${merchant.integrationStatus}`} /></div></article>
        </div>
        <article className="merchant-detail-card merchant-config-card"><h3>Transaction limits</h3><p className="merchant-help">Set per-transaction and daily processing limits in BDT.</p>
          <form className="merchant-config-form" onSubmit={(event) => onSubmit(event, 'limits', merchant.id)}>
            <label>Per-transaction limit (BDT)<input type="number" name="transactionLimit" min="1" step="1" required defaultValue={merchant.transactionLimit} /></label>
            <label>Daily limit (BDT)<input type="number" name="dailyLimit" min="1" step="1" required defaultValue={merchant.dailyLimit} /></label>
            <button type="submit" className="merchant-btn merchant-btn--primary">Save limits</button>
          </form>
        </article>
        <article className="merchant-detail-card merchant-config-card"><h3>Merchant permissions</h3><p className="merchant-help">Choose which payment capabilities are available to this account.</p>
          <form className="merchant-permission-form" onSubmit={(event) => onSubmit(event, 'permissions', merchant.id)}>
            <div className="merchant-permission-grid">
              {PERMISSION_OPTIONS.map(([key, title, description]) => (
                <label key={key} className="merchant-permission"><input type="checkbox" name="permission" value={key} defaultChecked={merchant.permissions.includes(key)} /><span><strong>{title}</strong><small>{description}</small></span></label>
              ))}
            </div>
            <button type="submit" className="merchant-btn merchant-btn--primary">Save permissions</button>
          </form>
        </article>
        <article className="merchant-detail-card"><h3>Recent transaction history</h3><div className="merchant-table-wrap"><table className="merchant-table merchant-transactions"><thead><tr><th>Reference</th><th>Date</th><th>Method</th><th>Amount</th><th>Status</th></tr></thead><tbody>
          {merchant.transactions.length
            ? merchant.transactions.map((transaction) => (
              <tr key={transaction.id}><td data-label="Reference">{transaction.id}</td><td data-label="Date">{fmtDateTime(transaction.date)}</td><td data-label="Method">{transaction.method}</td><td data-label="Amount">{money.format(transaction.amount)}</td><td data-label="Status"><span className={`merchant-status merchant-status--${transaction.status === 'successful' ? 'active' : 'rejected'}`}>{transaction.status}</span></td></tr>
            ))
            : <EmptyRow colSpan={5}>No transactions recorded for this account yet.</EmptyRow>}
        </tbody></table></div></article>
      </div>
    </Dialog>
  );
}

export default function MerchantManagement() {
  const { toast, reportError } = useApp();
  const profileIdRef = useRef(null);
  const searchTimer = useRef();
  const [data, load] = usePageData(async () => {
    const profileId = profileIdRef.current;
    const [merchants, visible, profile] = await Promise.all([
      DataService.getMerchants(),
      DataService.getMerchants({ status: sessionState.merchantStatus, q: sessionState.merchantQuery }),
      profileId ? DataService.getMerchant(profileId) : null,
    ]);
    return { merchants, visible, profile, query: sessionState.merchantQuery, status: sessionState.merchantStatus };
  });
  /** Re-renders the page, optionally with a merchant profile open. */
  const render = (profileId = null, options) => { profileIdRef.current = profileId; return load(options); };

  useEffect(() => {
    render().catch(reportError('Failed to load merchant records'));
    return () => clearTimeout(searchTimer.current);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const closeProfile = () => render().catch(reportError('Unable to close merchant profile'));
  useEscape(Boolean(data?.profile), closeProfile);

  const onSearch = (event) => {
    sessionState.merchantQuery = event.target.value;
    clearTimeout(searchTimer.current);
    // Keep the table (and the focused search box) on screen while results refresh.
    searchTimer.current = setTimeout(() => render(null, { silent: true }).catch(reportError('Failed to search merchant records')), 180);
  };
  const onStatusFilter = (event) => {
    sessionState.merchantStatus = event.target.value;
    render().catch(reportError('Failed to filter merchant records'));
  };

  const onAction = async (action, id) => {
    if (action === 'profile') { render(id).catch(reportError('Unable to load merchant profile')); return; }
    try {
      const merchant = await DataService.getMerchant(id);
      if (action === 'reject' && !window.confirm(`Reject the application for ${merchant.name}?`)) return;
      if (action === 'approve' && merchant.verificationStatus !== 'verified') {
        toast('Verify business information before approving this application');
        return;
      }
      if (action === 'approve') await DataService.updateMerchant(id, { applicationStatus: 'approved', status: 'active' });
      if (action === 'reject') await DataService.updateMerchant(id, { applicationStatus: 'rejected', status: 'rejected' });
      if (action === 'verify') await DataService.updateMerchant(id, { verificationStatus: 'verified' });
      if (action === 'toggle-status') await DataService.updateMerchant(id, { status: merchant.status === 'active' ? 'suspended' : 'active' });
      const messages = { approve: 'Merchant application approved', reject: 'Merchant application rejected', verify: 'Business information verified', 'toggle-status': merchant.status === 'active' ? 'Merchant account suspended' : 'Merchant account activated' };
      toast(messages[action]);
      await render(data?.profile ? id : null);
    } catch (err) {
      console.error(err);
      toast('Unable to complete merchant action');
    }
  };

  const onSubmit = async (event, kind, id) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      if (kind === 'limits') {
        const transactionLimit = Number(form.elements.transactionLimit.value);
        const dailyLimit = Number(form.elements.dailyLimit.value);
        if (!Number.isFinite(transactionLimit) || !Number.isFinite(dailyLimit) || transactionLimit <= 0 || dailyLimit <= 0 || dailyLimit < transactionLimit) {
          toast('Daily limit must be at least the per-transaction limit');
          return;
        }
        await DataService.updateMerchant(id, { transactionLimit, dailyLimit });
        toast('Transaction limits saved');
      } else {
        const permissions = [...form.querySelectorAll('input[name="permission"]:checked')].map((input) => input.value);
        await DataService.updateMerchant(id, { permissions });
        toast('Merchant permissions saved');
      }
      await render(id);
    } catch (err) {
      console.error(err);
      toast('Unable to save merchant settings');
    }
  };

  if (!data) return <Skeleton />;
  const { merchants, visible, profile } = data;
  const counts = merchants.reduce((result, merchant) => {
    result[merchant.status] = (result[merchant.status] || 0) + 1;
    return result;
  }, {});
  const applications = merchants.filter((merchant) => merchant.applicationStatus === 'pending');

  return (
    <>
      <header className="merchant-page-head">
        <div><p className="merchant-eyebrow">MERCHANT OPERATIONS</p><h1>Merchant Management</h1><p>Review applications, monitor account health, and manage merchant access.</p></div>
        <span className="merchant-demo-note"><Icon name="alert" /> Live data · changes are saved and audited</span>
      </header>
      <div className="merchant-summary">
        <SummaryCard icon="users" color="blue" label="Merchant records" value={nfIN.format(merchants.length)} />
        <SummaryCard icon="check" color="green" label="Active" value={nfIN.format(counts.active || 0)} />
        <SummaryCard icon="clock" color="amber" label="Applications to review" value={nfIN.format(applications.length)} />
        <SummaryCard icon="pause" color="red" label="Suspended" value={nfIN.format(counts.suspended || 0)} />
      </div>
      <section className="card merchant-panel">
        <header className="card__head"><div><h2><Icon name="clock" className="h-ico h-ico--amber" />New Merchant Applications</h2><p className="card__sub">Verify submitted business information before deciding on an application.</p></div><span className="merchant-count">{applications.length} awaiting review</span></header>
        {applications.length
          ? (
            <div className="merchant-table-wrap"><table className="merchant-table"><thead><tr><th>Merchant</th><th>Owner</th><th>Business details</th><th>Applied</th><th>Verification</th><th>Review actions</th></tr></thead><tbody>
              {applications.map((merchant) => {
                const verified = merchant.verificationStatus === 'verified';
                return (
                  <tr key={merchant.id}>
                    <td data-label="Merchant"><MerchantIdentity merchant={merchant} pending /></td>
                    <td data-label="Owner">{merchant.owner}</td>
                    <td data-label="Business">{merchant.category}<small className="merchant-secondary">{merchant.businessId}</small></td>
                    <td data-label="Applied">{merchant.joinedAt}</td>
                    <td data-label="Verification"><span className="merchant-status merchant-status--pending">{verificationLabel(merchant.verificationStatus)}</span></td>
                    <td data-label="Review"><div className="merchant-row-actions">
                      <button type="button" className="merchant-btn merchant-btn--subtle" onClick={() => onAction('profile', merchant.id)}>Review</button>
                      <button type="button" className="merchant-btn merchant-btn--approve" disabled={!verified} title={!verified ? VERIFY_FIRST : undefined} onClick={() => onAction('approve', merchant.id)}>Approve</button>
                      <button type="button" className="merchant-btn merchant-btn--reject" onClick={() => onAction('reject', merchant.id)}>Reject</button>
                    </div></td>
                  </tr>
                );
              })}
            </tbody></table></div>
          )
          : <div className="merchant-empty">No merchant applications are awaiting review.</div>}
      </section>
      <section className="card merchant-panel">
        <header className="card__head"><div><h2><Icon name="store" className="h-ico h-ico--blue" />Registered Merchants</h2><p className="card__sub">Search accounts and open a profile to manage activity and access.</p></div></header>
        <div className="merchant-toolbar">
          <label className="merchant-search"><Icon name="search" /><input type="search" id="merchantSearch" placeholder="Search name, owner, email or ID" defaultValue={data.query} onChange={onSearch} /></label>
          <label className="merchant-filter"><span>Status</span><select id="merchantStatusFilter" defaultValue={data.status} onChange={onStatusFilter}>
            {['all', 'active', 'suspended', 'pending', 'rejected'].map((status) => <option key={status} value={status}>{status === 'all' ? 'All statuses' : merchantStatusLabel(status)}</option>)}
          </select></label>
        </div>
        <div className="merchant-table-wrap"><table className="merchant-table"><thead><tr><th>Merchant</th><th>Owner</th><th>Business</th><th>Joined</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {visible.length
              ? visible.map((merchant) => (
                <tr key={merchant.id}>
                  <td data-label="Merchant"><MerchantIdentity merchant={merchant} /></td>
                  <td data-label="Owner">{merchant.owner}</td>
                  <td data-label="Business">{merchant.category}</td>
                  <td data-label="Joined">{merchant.joinedAt}</td>
                  <td data-label="Status"><span className={`merchant-status merchant-status--${merchant.status}`}>{merchantStatusLabel(merchant.status)}</span></td>
                  <td data-label="Actions"><div className="merchant-row-actions">
                    <button type="button" className="merchant-btn merchant-btn--subtle" onClick={() => onAction('profile', merchant.id)}>View profile</button>
                    {merchant.status === 'active'
                      ? <button type="button" className="merchant-icon-action" aria-label={`Suspend ${merchant.name}`} title="Suspend account" onClick={() => onAction('toggle-status', merchant.id)}><Icon name="pause" /></button>
                      : merchant.status === 'suspended' && <button type="button" className="merchant-icon-action merchant-icon-action--activate" aria-label={`Activate ${merchant.name}`} title="Activate account" onClick={() => onAction('toggle-status', merchant.id)}><Icon name="check" /></button>}
                  </div></td>
                </tr>
              ))
              : <EmptyRow colSpan={6}>No merchants match your search.</EmptyRow>}
          </tbody></table></div>
        <p className="merchant-record-note">Showing {visible.length} of {merchants.length} merchant accounts. Transaction limits and permissions are stored as admin policy.</p>
      </section>
      {profile && <MerchantProfileDialog merchant={profile} onAction={onAction} onSubmit={onSubmit} onClose={closeProfile} />}
    </>
  );
}
