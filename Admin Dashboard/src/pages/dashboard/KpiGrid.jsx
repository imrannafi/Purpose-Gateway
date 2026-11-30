import Icon from '../../components/common/Icon.jsx';
import DataService from '../../services/dataService.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { nfIN } from '../../lib/format.js';

async function loadKpiCards(range) {
  const [k, merchants, providers] = await Promise.all([
    DataService.getKpis(range),
    DataService.getMerchantStats(),
    DataService.getProviders(),
  ]);
  return [
    { cls: 'blue', icon: 'users', label: 'Total Registered Merchants', value: nfIN.format(merchants.total) },
    { cls: 'green', icon: 'user', label: 'Active Merchants', value: nfIN.format(merchants.active) },
    { cls: 'primary', icon: 'card', label: 'Total Transactions', value: nfIN.format(k.totalTransactions) },
    { cls: 'blue', icon: 'dollar', label: 'Total Transaction Volume (BDT)', value: '৳ ' + nfIN.format(k.totalVolume) },
    { cls: 'green', icon: 'check', label: 'Successful Transactions', value: nfIN.format(k.successfulTransactions) },
    { cls: 'red', icon: 'excl', label: 'Failed Transactions', value: nfIN.format(k.failedTransactions) },
    { cls: 'amber', icon: 'clock', label: 'Pending Transactions', value: nfIN.format(k.pendingTransactions) },
    { cls: 'green', icon: 'pulse', label: 'Overall Payment Success Rate', value: k.successRate + '%' },
    { cls: 'violet', icon: 'shield', label: 'Active Payment Providers', value: nfIN.format(providers.length) },
    { cls: 'red', icon: 'dollar', label: 'Total Refunds', value: nfIN.format(k.totalRefunds) },
  ];
}

export default function KpiGrid() {
  const { ready, range, refreshKeys, reportError } = useApp();
  const [cards, loading] = useAsync(() => loadKpiCards(range), [range, refreshKeys.kpis], { enabled: ready, onError: reportError('Failed to load dashboard data') });

  return (
    <div className="kpis kpis--stats" id="kpis" aria-live="polite">
      {loading
        ? Array.from({ length: 10 }, (_, i) => <div key={i} className="kpi skeleton" />)
        : (cards || []).map((card) => (
          <article key={card.label} className={`kpi kpi--${card.cls}`}>
            <span className="kpi__ico"><Icon name={card.icon} /></span>
            <div className="kpi__body">
              <div className="kpi__label">{card.label}</div>
              <div className="kpi__value">{card.value}</div>
            </div>
          </article>
        ))}
    </div>
  );
}
