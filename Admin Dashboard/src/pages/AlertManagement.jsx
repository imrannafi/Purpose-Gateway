import { useEffect } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import EmptyRow from '../components/common/EmptyRow.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData } from '../hooks/usePageData.js';
import { sessionState } from '../state/sessionState.js';
import { fmtDateTime, nfIN, timeAgo } from '../lib/format.js';

const thresholdsOf = (rule) => [rule.threshold, rule.secondaryThreshold].filter(Boolean);

function AlertPreferenceCard({ ruleKey, rule, config }) {
  const thresholds = thresholdsOf(rule);
  return (
    <article className="alert-preference-card">
      <div className="alert-preference-card__heading"><div><h3>{rule.label}</h3><p>{rule.description}</p></div>
        <label className="alert-toggle"><input type="checkbox" name={`enabled:${ruleKey}`} defaultChecked={config.enabled} /><span>Enabled</span></label></div>
      {thresholds.length > 0 && (
        <div className="alert-thresholds">
          {thresholds.map((threshold) => (
            <label key={threshold.field} className="alert-threshold"><span>{threshold.label}</span>
              <span className="alert-threshold__input"><input type="number" name={`${ruleKey}.${threshold.field}`} min={threshold.min} max={threshold.max} step={threshold.step} defaultValue={config[threshold.field]} required /><small>{threshold.unit}</small></span>
            </label>
          ))}
        </div>
      )}
      <div className="alert-delivery"><span>Delivery</span>
        <label className="alert-toggle"><input type="checkbox" name={`inApp:${ruleKey}`} defaultChecked={config.inApp} /><span>In-app</span></label>
        <label className="alert-toggle"><input type="checkbox" name={`email:${ruleKey}`} defaultChecked={config.email} /><span>Email</span></label>
      </div>
    </article>
  );
}

export default function AlertManagement() {
  const { toast, reportError, refresh, refreshKeys } = useApp();
  const [data, load] = usePageData(async () => {
    const filters = { ...sessionState.alertFilters };
    const [preferenceData, allNotifications] = await Promise.all([
      DataService.getAlertPreferences(),
      DataService.getNotifications(),
    ]);
    return { ...preferenceData, allNotifications, filters };
  });

  // Reload on entry and whenever notifications are marked read from the top bar menu.
  useEffect(() => { load().catch(reportError('Failed to load notification and alert settings')); }, [refreshKeys.alerts]); // eslint-disable-line react-hooks/exhaustive-deps

  const onSavePreferences = async (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const { rules } = data;
    const next = Object.fromEntries(Object.keys(rules).map((key) => {
      const value = { enabled: formData.has(`enabled:${key}`), inApp: formData.has(`inApp:${key}`), email: formData.has(`email:${key}`) };
      for (const threshold of thresholdsOf(rules[key])) {
        value[threshold.field] = Number(formData.get(`${key}.${threshold.field}`));
      }
      return [key, value];
    }));
    try {
      const result = await DataService.saveAlertPreferences(next);
      await load();
      toast(result.demo ? 'Alert preferences saved for this demo session' : 'Alert preferences saved');
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to save alert preferences');
    }
  };

  const onFilter = (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    sessionState.alertFilters = {
      category: String(formData.get('category') || 'all'),
      status: String(formData.get('status') || 'all'),
      q: String(formData.get('q') || '').trim(),
    };
    load().catch(reportError('Unable to filter notifications'));
  };

  const markRead = async (id) => {
    try {
      if (id) await DataService.markNotificationRead(id);
      else await DataService.markAllNotificationsRead();
      refresh('notifications');
      await load();
      toast(id ? 'Notification marked as read' : 'All notifications marked as read');
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to update notification status');
    }
  };

  if (!data) return <Skeleton />;
  const { preferences, rules, allNotifications, filters } = data;
  const query = filters.q.toLowerCase();
  const alerts = allNotifications.filter((item) => {
    const matchesCategory = filters.category === 'all' || item.category === filters.category;
    const matchesStatus = filters.status === 'all' || (filters.status === 'unread' ? !item.read : item.read);
    return matchesCategory && matchesStatus && (!query || `${item.title} ${rules[item.category]?.label || ''}`.toLowerCase().includes(query));
  });
  const unreadCount = allNotifications.filter((item) => !item.read).length;

  return (
    <>
      <header className="provider-page-head alert-page-head">
        <div><p className="merchant-eyebrow">PLATFORM OPERATIONS</p><h1>Notification &amp; Alert Management</h1><p>Configure operational alert preferences and thresholds, then review recent platform notifications.</p></div>
        <span className="merchant-demo-note"><Icon name="bell" /> {data.demo || DataService.isDemoMode() ? 'Demo workspace · preferences reset on reload' : 'Preferences are managed by your account'}</span>
      </header>
      <div className="merchant-summary alert-summary">
        <SummaryCard icon="bell" color="violet" label="Recent alerts" value={nfIN.format(allNotifications.length)} note="Across configured categories" />
        <SummaryCard icon="alert" color="amber" label="Unread alerts" value={nfIN.format(unreadCount)} note="Require review" />
        <SummaryCard icon="check" color="green" label="Alert categories" value={nfIN.format(Object.keys(rules).length)} note="Configured for this admin" />
      </div>
      <form id="alertPreferencesForm" onSubmit={onSavePreferences}>
        <section className="card alert-preferences-panel">
          <header className="card__head"><div><h2><Icon name="gear" /> Alert preferences &amp; thresholds</h2><p className="card__sub">Choose which event types to receive and where they should be delivered.</p></div></header>
          <div className="alert-preference-grid">
            {Object.entries(rules).map(([key, rule]) => <AlertPreferenceCard key={key} ruleKey={key} rule={rule} config={preferences[key]} />)}
          </div>
          <div className="alert-save-bar"><p>Thresholds are evaluated by the backend alerting service. This dashboard does not send email or monitor live transactions.</p><button type="submit" className="merchant-btn merchant-btn--primary">Save preferences</button></div>
        </section>
      </form>
      <section className="card alert-inbox-panel">
        <header className="card__head"><div><h2><Icon name="bell" /> Recent notifications</h2><p className="card__sub">{nfIN.format(alerts.length)} of {nfIN.format(allNotifications.length)} alerts · {nfIN.format(unreadCount)} unread</p></div><button type="button" className="merchant-btn" disabled={!unreadCount} onClick={() => markRead(null)}>Mark all read</button></header>
        <form id="alertFilters" className="alert-filters" onSubmit={onFilter}>
          <label>Category<select name="category" defaultValue={filters.category}><option value="all">All categories</option>{Object.entries(rules).map(([key, rule]) => <option key={key} value={key}>{rule.label}</option>)}</select></label>
          <label>Status<select name="status" defaultValue={filters.status}><option value="all">All alerts</option><option value="unread">Unread</option><option value="read">Read</option></select></label>
          <label className="alert-filter-search">Search<input type="search" name="q" defaultValue={filters.q} placeholder="Search alert title or category" /></label>
          <button type="submit" className="merchant-btn"><Icon name="search" /> Filter</button>
        </form>
        <div className="merchant-table-wrap alert-table-wrap"><table className="merchant-table alert-table"><thead><tr><th>Alert</th><th>Category</th><th>Severity</th><th>Received</th><th>Status</th><th>Action</th></tr></thead><tbody>
          {alerts.length
            ? alerts.map((item) => (
              <tr key={item.id} className={item.read ? '' : 'alert-row--unread'}>
                <td data-label="Alert"><strong>{item.title}</strong><small>{rules[item.category]?.description || 'Platform notification'}</small></td>
                <td data-label="Category">{rules[item.category]?.label || item.category}</td>
                <td data-label="Severity"><span className={`alert-severity alert-severity--${item.level}`}>{item.level}</span></td>
                <td data-label="Received">{timeAgo(item.createdAt)}<small>{fmtDateTime(item.createdAt)}</small></td>
                <td data-label="Status"><span className={`merchant-status merchant-status--${item.read ? 'active' : 'pending'}`}>{item.read ? 'Read' : 'Unread'}</span></td>
                <td data-label="Action"><div className="merchant-row-actions"><a className="merchant-btn merchant-btn--subtle" href={`#${item.page || 'alerts'}`}>Open</a>{!item.read && <button type="button" className="merchant-btn" onClick={() => markRead(item.id)}>Mark read</button>}</div></td>
              </tr>
            ))
            : <EmptyRow colSpan={6}>No notifications match these filters.</EmptyRow>}
        </tbody></table></div>
        <p className="alert-safety-note">This list contains sample notifications in demo mode. Production alert generation, delivery, escalation, and retention must be handled by authenticated backend services.</p>
      </section>
    </>
  );
}
