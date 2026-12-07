import Icon from '../../components/common/Icon.jsx';
import ProviderLogo from '../../components/common/ProviderLogo.jsx';
import ViewAllLink from './ViewAllLink.jsx';
import { capitalize } from '../../lib/format.js';

export default function ProvidersHealthCard({ providers, loading }) {
  const healthy = providers && providers.length > 0 && providers.every((p) => p.status === 'online' || p.status === 'unknown');
  return (
    <article className="card" id="providersCard">
      <header className="card__head">
        <h2><Icon name="pulse" className="h-ico h-ico--violet" />Payment Providers Health</h2>
        <ViewAllLink page="providers" />
      </header>
      <div className="providers" id="providers">
        {loading
          ? Array.from({ length: 5 }, (_, i) => <div key={i} className="provider skeleton" style={{ height: 140 }} />)
          : (providers || []).map((p) => (
            <div key={p.id || p.code} className="provider" title={`Success ${p.successRate ?? "—"}% · Avg latency ${p.avgLatencyMs != null ? `${p.avgLatencyMs} ms` : "not measured"}`}>
              <div className="provider__logo"><ProviderLogo code={p.code} /></div>
              <div className="provider__name">{p.name}</div>
              <div className={`provider__status ${p.status === 'online' || p.status === 'unknown' ? '' : p.status === 'degraded' ? 'is-degraded' : 'is-down'}`}>{p.status === 'unknown' ? 'Not monitored' : capitalize(p.status)}</div>
              <div className="provider__uptime">{p.uptime != null ? `${p.uptime}% uptime` : p.successRate != null ? `${p.successRate}% success` : "No data yet"}</div>
            </div>
          ))}
      </div>
      <div className={`providers__status${providers && !healthy ? ' is-warn' : ''}`} id="providersStatus">
        {providers && (
          <>
            <span className="tick"><Icon name={healthy ? 'check' : 'excl'} /></span>
            {healthy ? 'All Payment Providers are Healthy' : providers.length ? 'Some providers need attention' : 'No Payment Providers are Enabled'}
          </>
        )}
      </div>
    </article>
  );
}
