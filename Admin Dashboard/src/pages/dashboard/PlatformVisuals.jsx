import Icon from '../../components/common/Icon.jsx';
import ProviderLogo from '../../components/common/ProviderLogo.jsx';
import DataService from '../../services/dataService.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { nfIN } from '../../lib/format.js';

/** "Payment Method Distribution" donut + legend. */
export function PaymentDistributionCard() {
  const { ready, range, reportError } = useApp();
  const [data] = useAsync(async () => {
    const [methods, kpis] = await Promise.all([
      DataService.getPaymentMethodDistribution(range),
      DataService.getKpis(range),
    ]);
    return { methods, kpis };
  }, [range], { enabled: ready, onError: reportError('Failed to load dashboard data') });

  let content = null;
  if (data) {
    const total = data.methods.reduce((sum, method) => sum + method.count, 0);
    let angle = 0;
    const segments = data.methods.map((method) => {
      const percent = total ? (method.count / total) * 100 : 0;
      const start = angle;
      angle += percent;
      return { ...method, percent, start, end: angle };
    });
    const gradient = segments.map((segment) => `${segment.color} ${segment.start}% ${segment.end}%`).join(', ');
    content = (
      <>
        <div className="distribution__donut" style={{ '--distribution-gradient': `conic-gradient(${gradient})` }} aria-hidden="true">
          <div><strong>{nfIN.format(data.kpis.totalTransactions)}</strong><span>transactions</span></div>
        </div>
        <ul className="distribution__legend">
          {segments.map((method) => (
            <li key={method.code}><span className="distribution__logo"><ProviderLogo code={method.code} /></span><span>{method.name}</span><strong>{method.percent.toFixed(1)}%</strong></li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <article className="card">
      <header className="card__head"><h2><Icon name="card" className="h-ico h-ico--violet" />Payment Method Distribution</h2></header>
      <div className="distribution" id="paymentDistribution" role="img" aria-label="Transaction share by payment method">{content}</div>
    </article>
  );
}

/** "Provider Performance Comparison" bars (success rate against a 95% baseline). */
export function ProviderComparisonCard({ providers }) {
  return (
    <article className="card">
      <header className="card__head"><h2><Icon name="pulse" className="h-ico h-ico--green" />Provider Performance Comparison</h2></header>
      <div className="provider-comparison" id="providerComparison">
        {providers && (
          <>
            {providers.map((provider) => {
              const rate = Math.max(0, Math.min(100, Number(provider.successRate) || 0));
              const latency = Math.max(0, Number(provider.avgLatencyMs) || 0);
              const relativeRate = Math.max(0, Math.min(100, (rate - 95) * 20));
              return (
                <div key={provider.id || provider.code} className="provider-compare">
                  <div className="provider-compare__head"><strong className="provider-compare__identity"><ProviderLogo code={provider.code} />{provider.name}</strong><span>{rate.toFixed(1)}% success</span></div>
                  <div className="provider-compare__track" role="img" aria-label={`${provider.name} success rate ${rate.toFixed(1)} percent; chart baseline 95 percent`}><span style={{ width: `${relativeRate}%` }} /></div>
                  <small>{latency ? `${nfIN.format(latency)} ms avg latency` : 'Latency unavailable'}</small>
                </div>
              );
            })}
            <p className="comparison-note">Success-rate bars use a 95% baseline.</p>
          </>
        )}
      </div>
    </article>
  );
}

/** "Daily Transaction Activity" bars for the last seven days. */
export function DailyActivityCard() {
  const { ready, reportError } = useApp();
  const [days] = useAsync(() => DataService.getDailyActivity(), [], { enabled: ready, onError: reportError('Failed to load dashboard data') });
  const max = days ? Math.max(1, ...days.map((day) => day.total)) : 1;
  return (
    <article className="card">
      <header className="card__head"><h2><Icon name="bars" className="h-ico h-ico--blue" />Daily Transaction Activity</h2></header>
      <div className="daily-activity" id="dailyActivity" role="img" aria-label="Daily transaction counts for the last seven days">
        {(days || []).map((day) => (
          <div key={day.label} className="daily-activity__item" title={`${day.label}: ${nfIN.format(day.total)} transactions`}>
            <span className="daily-activity__value">{nfIN.format(day.total)}</span>
            <span className="daily-activity__bar"><i style={{ height: `${Math.max(6, Math.round(day.total / max * 100))}%` }} /></span>
            <span className="daily-activity__label">{day.label}</span>
          </div>
        ))}
      </div>
    </article>
  );
}
