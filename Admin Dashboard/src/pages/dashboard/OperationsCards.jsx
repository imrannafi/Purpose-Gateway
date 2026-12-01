import Icon from '../../components/common/Icon.jsx';
import ViewAllLink from './ViewAllLink.jsx';
import DataService from '../../services/dataService.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { capitalize, fmtDateTime, nfIN, timeAgo } from '../../lib/format.js';

export function SmartRoutingCard() {
  return (
    <article className="card" id="routingCard">
      <header className="card__head card__head--top">
        <div>
          <h2><span className="h-badge h-badge--violet"><Icon name="cog" /></span>Smart Routing Rules</h2>
          <p className="card__sub">Manage routing rules for better success rate.</p>
        </div>
        <a href="#routing" className="pill-btn">Manage Rules <Icon name="arrow" /></a>
      </header>
      <div className="flow">
        <div className="flow__step"><span className="flow__ico flow__ico--blue"><Icon name="users" /></span>Customer<br />Request</div>
        <Icon name="arrow" className="flow__arrow" />
        <div className="flow__step"><span className="flow__ico flow__ico--ring"><Icon name="cog" /></span>Smart<br />Routing</div>
        <Icon name="arrow" className="flow__arrow" />
        <div className="flow__step"><span className="flow__ico flow__ico--green"><Icon name="check" /></span>Best Provider<br />Selected</div>
      </div>
    </article>
  );
}

export function MerchantStatsCard() {
  const { ready, reportError } = useApp();
  const [stats] = useAsync(() => DataService.getMerchantStats(), [], { enabled: ready, onError: reportError('Failed to load dashboard data') });
  return (
    <article className="card" id="merchantCard">
      <header className="card__head card__head--top">
        <div>
          <h2><Icon name="store" className="h-ico h-ico--blue" />Merchant Management</h2>
          <p className="card__sub" id="merchantTotal">Total Merchants: {stats ? nfIN.format(stats.total) : '—'}</p>
        </div>
        <ViewAllLink page="merchants" />
      </header>
      <div className="mstats" id="merchantStats">
        {stats && (
          <>
            <div className="mstat mstat--blue"><span className="mstat__ico"><Icon name="user" /></span><strong>{nfIN.format(stats.total)}</strong><span>Total</span></div>
            <div className="mstat mstat--green"><span className="mstat__ico"><Icon name="check" /></span><strong>{nfIN.format(stats.active)}</strong><span>Active</span></div>
            <div className="mstat mstat--red"><span className="mstat__ico"><Icon name="pause" /></span><strong>{nfIN.format(stats.suspended)}</strong><span>Suspended</span></div>
          </>
        )}
      </div>
    </article>
  );
}

export function RiskAlertsCard() {
  const { ready, refreshKeys, setRiskBadge, reportError } = useApp();
  const [summary] = useAsync(async () => {
    const result = await DataService.getRiskSummary();
    setRiskBadge(result.openCount);
    return result;
  }, [refreshKeys.risk], { enabled: ready, onError: reportError('Failed to load dashboard data') });
  return (
    <article className="card card--risk" id="riskCard">
      <header className="card__head">
        <h2><span className="h-badge h-badge--red"><Icon name="excl" /></span>Risk Alerts</h2>
        <ViewAllLink page="risk" />
      </header>
      <div className="risk">
        <div className="risk__count">
          <strong id="riskCount">{summary ? summary.openCount : '—'}</strong>
          <span>Requires Attention</span>
          <a href="#risk" className="pill-btn pill-btn--red">View Alerts <Icon name="arrow" /></a>
        </div>
        <ul className="risk__list" id="riskList">
          {(summary?.byType || []).map((t) => <li key={t.label} className={`sev-${t.severity}`}>{t.label}</li>)}
        </ul>
        <svg className="risk__bg" aria-hidden="true"><use href="#i-alert" /></svg>
      </div>
    </article>
  );
}

const ACT_ICON = {
  transaction: ['green', 'plus'],
  routing: ['blue', 'cog'],
  risk: ['red', 'excl'],
  merchant: ['violet', 'user'],
  refund: ['red', 'dollar'],
  provider: ['blue', 'pulse'],
};

export function RecentActivityCard() {
  const { ready, reportError } = useApp();
  const [list] = useAsync(() => DataService.getRecentActivity(6), [], { enabled: ready, onError: reportError('Failed to load dashboard data') });
  return (
    <article className="card" id="activityCard">
      <header className="card__head">
        <h2><Icon name="clock" className="h-ico h-ico--violet" />Recent Platform Activity</h2>
        <ViewAllLink page="activity" />
      </header>
      <ul className="activity" id="activity">
        {(list || []).map((a, index) => {
          const [color, icon] = ACT_ICON[a.kind] || ['blue', 'pulse'];
          return (
            <li key={a.id || index}>
              <span className={`act-ico act-ico--${color}`}><Icon name={icon} /></span>
              <div className="act-main"><strong>{a.title}</strong>{a.meta && <small>{a.meta}</small>}</div>
              <span className="act-time">{timeAgo(a.createdAt)}</span>
              <span className={`badge badge--${a.status}`}>{capitalize(a.status)}</span>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

export function AuditLogCard() {
  const { ready, refreshKeys, reportError } = useApp();
  const [list] = useAsync(() => DataService.getAuditLogs(4), [refreshKeys.audit], { enabled: ready, onError: reportError('Failed to load audit log') });
  return (
    <article className="card" id="auditCard">
      <header className="card__head">
        <h2><Icon name="file" className="h-ico h-ico--blue" />Audit Logs</h2>
        <ViewAllLink page="audit" />
      </header>
      <div className="table-wrap">
        <table className="table" id="auditTable">
          <thead><tr><th>Time</th><th>Action</th><th>Performed By</th><th>IP Address</th></tr></thead>
          <tbody>
            {(list || []).map((l, index) => (
              <tr key={l.id || index}>
                <td data-label="Time">{fmtDateTime(l.createdAt)}</td>
                <td data-label="Action">{l.action}</td>
                <td data-label="Performed By">{l.actorName}</td>
                <td data-label="IP Address">{l.ipAddress}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
