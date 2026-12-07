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
import { healthStatusLabel } from '../lib/labels.js';

function HealthBadge({ status }) {
  return <span className={`system-health-badge system-health-badge--${status}`}><i />{healthStatusLabel(status)}</span>;
}

function Panel({ icon, title, subtitle, badge, className = '', children }) {
  return (
    <section className={`card system-monitor-panel ${className}`.trim()}>
      <header className="card__head"><div><h2><Icon name={icon} /> {title}</h2><p className="card__sub">{subtitle}</p></div>{badge}</header>
      {children}
    </section>
  );
}

export default function SystemMonitor() {
  const { reportError, setSystemHealth } = useApp();
  const [data, load] = usePageData(async () => {
    const filters = { ...sessionState.systemMonitorFilters };
    const health = await DataService.getSystemHealth(filters);
    const providersOnline = health.providers.filter((provider) => provider.status === 'green').length;
    setSystemHealth({
      status: health.status,
      title: health.status === 'green' ? 'System Healthy' : health.status === 'yellow' ? 'System Degraded' : 'System Critical',
      description: `${providersOnline} of ${health.providers.length} providers healthy · ${nfIN.format(health.api.averageResponseMs)} ms API response`,
    });
    return { ...health, providersOnline, filters };
  });

  useEffect(() => { load().catch(reportError('Failed to load system health data')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onRefresh = () => load().catch(reportError('Failed to refresh system health data'));
  const onFilter = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    sessionState.systemMonitorFilters = { level: String(form.get('level') || 'all'), q: String(form.get('q') || '').trim() };
    load().catch(reportError('Failed to filter system logs'));
  };

  if (!data) return <Skeleton />;
  const { status: worstStatus, providersOnline, filters } = data;
  const performanceMax = Math.max(1, ...data.performance.map((point) => point.responseMs));
  const components = [
    { ...data.api, name: 'Core API', detail: `${nfIN.format(data.api.uptime)}% uptime · ${nfIN.format(data.api.averageResponseMs)} ms avg` },
    { ...data.database, name: 'Primary database', detail: data.database.detail || `${nfIN.format(data.database.connections)} / ${nfIN.format(data.database.connectionLimit)} connections · ${nfIN.format(data.database.replicationLagMs)} ms replication lag` },
    { ...data.webhook, name: 'Webhook delivery', detail: `${nfIN.format(data.webhook.pending)} pending · ${nfIN.format(data.webhook.failed24h)} failed in 24h` },
    { ...data.jobs, name: 'Background jobs', detail: `${nfIN.format(data.jobs.queued)} queued · ${nfIN.format(data.jobs.failed24h)} failed in 24h` },
  ];

  return (
    <>
      <header className="provider-page-head system-monitor-head">
        <div><p className="merchant-eyebrow">PLATFORM OPERATIONS</p><h1>System Monitoring &amp; API Health</h1><p>Monitor API performance, payment providers, delivery pipelines, and platform infrastructure.</p></div>
        <div className="system-monitor-actions"><span className="merchant-demo-note"><Icon name="alert" /> Live data · Supabase</span><button type="button" className="merchant-btn merchant-btn--primary" onClick={onRefresh}><Icon name="pulse" /> Refresh</button></div>
      </header>
      <section className={`system-health-overview system-health-overview--${worstStatus}`}>
        <div className="system-health-overview__status"><span className="system-health-pulse" /><div><small>SYSTEM HEALTH OVERVIEW</small><h2>{healthStatusLabel(worstStatus)}{worstStatus === 'yellow' ? ' · Attention recommended' : worstStatus === 'red' ? ' · Immediate attention required' : ''}</h2><p>Last updated {fmtDateTime(data.capturedAt)} · Status reflects the most severe monitored component.</p></div></div>
        <div className="system-health-overview__legend"><span className="system-health-legend system-health-legend--green">Green <small>Normal</small></span><span className="system-health-legend system-health-legend--yellow">Yellow <small>Degraded</small></span><span className="system-health-legend system-health-legend--red">Red <small>Critical</small></span></div>
      </section>
      <div className="merchant-summary system-monitor-summary">
        <SummaryCard icon="pulse" color="green" label="Core API uptime" value={`${nfIN.format(data.api.uptime)}%`} note={`${nfIN.format(data.api.averageResponseMs)} ms avg response`} />
        <SummaryCard icon="server" color="blue" label="API requests / min" value={nfIN.format(data.api.requestsPerMinute)} note={`${nfIN.format(data.api.failedRequests24h)} failed in 24h`} />
        <SummaryCard icon="card" color="violet" label="Providers available" value={`${providersOnline} / ${data.providers.length}`} note="Healthy payment integrations" />
        <SummaryCard icon="alert" color="amber" label="Webhook delivery" value={`${nfIN.format(data.webhook.deliveryRate)}%`} note={`${nfIN.format(data.webhook.pending)} awaiting delivery`} />
      </div>
      <div className="system-monitor-grid">
        <Panel icon="pulse" title="Performance analytics" subtitle="Core API average response time across the last 24 hours" badge={<HealthBadge status={data.api.status} />}>
          <div className="system-performance-chart" role="img" aria-label="Average API response time by time of day">
            {data.performance.map((point) => (
              <div key={point.label} className="system-performance-column" title={`${point.label} · ${nfIN.format(point.responseMs)} ms response · ${nfIN.format(point.errorRate)}% errors`}>
                <span>{nfIN.format(point.responseMs)} ms</span>
                <div className="system-performance-bar" style={{ height: `${Math.max(14, Math.round((point.responseMs / performanceMax) * 100))}%` }} />
                <small>{point.label}</small>
              </div>
            ))}
          </div>
          <div className="system-performance-meta"><span>p95 response <strong>{nfIN.format(data.api.p95ResponseMs)} ms</strong></span><span>Database replication lag <strong>{nfIN.format(data.database.replicationLagMs)} ms</strong></span></div>
        </Panel>
        <Panel icon="server" title="Platform components" subtitle="Availability and capacity indicators">
          <div className="system-component-list">
            {components.map((component) => (
              <div key={component.name} className="system-component-row"><span className={`system-component-indicator system-component-indicator--${component.status}`} /><div><strong>{component.name}</strong><small>{component.detail}</small></div><HealthBadge status={component.status} /></div>
            ))}
          </div>
        </Panel>
      </div>
      <Panel icon="card" title="Payment provider availability" subtitle="Provider health checks, response time, and transaction success rates" className="system-provider-panel">
        <div className="table-wrap system-monitor-table-wrap"><table className="data-table"><thead><tr><th>Provider</th><th>Status</th><th>Uptime</th><th>Avg response</th><th>Success rate</th><th>Failure rate</th></tr></thead><tbody>
          {data.providers.map((provider) => (
            <tr key={provider.name}><td>{provider.name}</td><td><HealthBadge status={provider.status} /></td><td>{nfIN.format(provider.uptime)}%</td><td>{nfIN.format(provider.averageResponseMs)} ms</td><td>{nfIN.format(provider.successRate)}%</td><td>{nfIN.format(provider.failureRate)}%</td></tr>
          ))}
        </tbody></table></div>
      </Panel>
      <div className="system-monitor-grid">
        <Panel icon="server" title="Platform services" subtitle="Service status reported in system_services">
          <div className="system-server-list">
            {data.servers.map((server) => (
              <article key={server.name} className="system-server-card">
                <div className="system-server-card__head"><strong>{server.name}</strong><HealthBadge status={server.status} /></div>
                {server.cpuPercent == null ? <p className="card__sub">{server.detail}</p> : [['CPU', server.cpuPercent], ['Memory', server.memoryPercent], ['Disk', server.diskPercent]].map(([label, value]) => (
                  <div key={label} className="system-resource"><div><span>{label}</span><strong>{nfIN.format(value)}%</strong></div><div className="system-resource-track"><span className={`system-resource-fill ${value >= 80 ? 'is-high' : ''}`} style={{ width: `${Math.min(value, 100)}%` }} /></div></div>
                ))}
              </article>
            ))}
          </div>
        </Panel>
        <Panel icon="gear" title="Background jobs" subtitle={`${nfIN.format(data.jobs.running)} running · ${nfIN.format(data.jobs.queued)} queued · oldest job ${nfIN.format(data.jobs.oldestQueuedMinutes)} min`}>
          <div className="table-wrap system-monitor-table-wrap"><table className="data-table"><thead><tr><th>Job</th><th>Queue</th><th>Status</th><th>Last run</th></tr></thead><tbody>
            {!data.backgroundJobs.length && <EmptyRow colSpan={4}>No queued or retrying webhook deliveries.</EmptyRow>}
            {data.backgroundJobs.map((job) => (
              <tr key={job.id}><td>{job.name}<small>{job.id}</small></td><td>{job.queue}</td><td><span className={`system-job-status system-job-status--${job.status}`}>{job.status}</span></td><td>{timeAgo(job.lastRunAt)}</td></tr>
            ))}
          </tbody></table></div>
        </Panel>
      </div>
      <div className="system-monitor-grid">
        <Panel icon="alert" title="Failed API requests" subtitle={`${nfIN.format(data.failedRequests.length)} recent failed requests · 24-hour total ${nfIN.format(data.api.failedRequests24h)}`}>
          <div className="table-wrap system-monitor-table-wrap"><table className="data-table"><thead><tr><th>Time</th><th>Method / route</th><th>HTTP</th><th>Duration</th><th>Summary</th></tr></thead><tbody>
            {!data.failedRequests.length && <EmptyRow colSpan={5}>No API requests failed with a server error in the last 24 hours.</EmptyRow>}
            {data.failedRequests.map((request) => (
              <tr key={request.id}><td>{timeAgo(request.at)}<small>{request.id}</small></td><td><span className="system-method">{request.method}</span> {request.route}</td><td><span className="system-http-code">{nfIN.format(request.statusCode)}</span></td><td>{nfIN.format(request.durationMs)} ms</td><td>{request.message}</td></tr>
            ))}
          </tbody></table></div>
        </Panel>
        <Panel icon="pulse" title="Webhook deliveries" subtitle={`${nfIN.format(data.webhook.failed24h)} failed in 24 hours · ${nfIN.format(data.webhook.averageDeliveryMs)} ms average delivery`}>
          <div className="table-wrap system-monitor-table-wrap"><table className="data-table"><thead><tr><th>Event</th><th>Destination</th><th>Status</th><th>Attempts</th></tr></thead><tbody>
            {!data.webhooks.length && <EmptyRow colSpan={4}>No webhook deliveries in the last 7 days.</EmptyRow>}
            {data.webhooks.map((webhook) => (
              <tr key={webhook.id}><td>{webhook.event}<small>{webhook.id} · {timeAgo(webhook.updatedAt)}</small></td><td>{webhook.destination}</td><td><span className={`system-job-status system-job-status--${webhook.status === 'delivered' ? 'completed' : webhook.status}`}>{webhook.status}</span></td><td>{nfIN.format(webhook.attempts)}</td></tr>
            ))}
          </tbody></table></div>
        </Panel>
      </div>
      <Panel icon="alert" title="Redacted error logs" subtitle="Secrets, credentials, request bodies, and payment data are excluded from these log entries." className="system-error-panel">
        <form className="system-log-filters" id="systemLogFilters" onSubmit={onFilter}>
          <label>Severity<select name="level" defaultValue={filters.level}><option value="all">All levels</option>{['critical', 'error', 'warning'].map((level) => <option key={level} value={level}>{capitalize(level)}</option>)}</select></label>
          <label>Search logs<input type="search" name="q" defaultValue={filters.q} placeholder="Service, message, or request ID" /></label>
          <button type="submit" className="merchant-btn"><Icon name="search" /> Apply filters</button>
        </form>
        <div className="table-wrap system-monitor-table-wrap"><table className="data-table"><thead><tr><th>Time</th><th>Level</th><th>Service</th><th>Sanitized message</th></tr></thead><tbody>
          {data.errorLogs.length
            ? data.errorLogs.map((log, index) => (
              <tr key={log.requestId || index}>
                <td data-label="Time">{timeAgo(log.at)}<small>{fmtDateTime(log.at)}</small></td>
                <td data-label="Level"><HealthBadge status={log.level === 'critical' || log.level === 'error' ? 'red' : 'yellow'} /><small>{log.level.toUpperCase()}</small></td>
                <td data-label="Service">{log.service}</td>
                <td data-label="Message">{log.message}<small>Reference: {log.requestId}</small></td>
              </tr>
            ))
            : <EmptyRow colSpan={4} className="system-empty-state">No logs match these filters.</EmptyRow>}
        </tbody></table></div>
      </Panel>
      <p className="system-monitor-footnote">Monitoring data is computed from API request logs, webhook deliveries, payment attempts and service status records in the database, and was captured at {fmtDateTime(data.capturedAt)}. Status thresholds are defined by the platform health-check service.</p>
    </>
  );
}
