import Icon from '../../components/common/Icon.jsx';
import { Menu, useMenuTrigger } from '../../components/layout/Dropdown.jsx';
import DataService from '../../services/dataService.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { RANGE_LABELS } from '../../lib/labels.js';
import KpiGrid from './KpiGrid.jsx';
import QuickActions from './QuickActions.jsx';
import ProvidersHealthCard from './ProvidersHealthCard.jsx';
import { TransactionAnalyticsCard, VolumeCard } from './TransactionCharts.jsx';
import { PaymentDistributionCard, ProviderComparisonCard, DailyActivityCard } from './PlatformVisuals.jsx';
import { SmartRoutingCard, MerchantStatsCard, RiskAlertsCard, RecentActivityCard, AuditLogCard } from './OperationsCards.jsx';

function RangeSelect() {
  const { range, setRange, closeMenus } = useApp();
  const trigger = useMenuTrigger('range');
  return (
    <div className="dropdown">
      <button className="select-btn select-btn--lg" id="rangeBtn" {...trigger}>
        <Icon name="calendar" /><span id="rangeLabel">{RANGE_LABELS[range]}</span><Icon name="chevron" className="chev" />
      </button>
      <Menu id="rangeMenu" menuId="range" className="menu menu--right">
        {Object.entries(RANGE_LABELS).map(([value, label]) => (
          <button key={value} className={range === value ? 'is-selected' : undefined} onClick={() => { setRange(value); closeMenus(); }}>{label}</button>
        ))}
      </Menu>
    </div>
  );
}

/** The dashboard view. It stays mounted (hidden) while module pages are open. */
export default function Dashboard({ hidden }) {
  const { ready, chartPeriod, refreshKeys, reportError } = useApp();
  const onError = reportError('Failed to load dashboard data');
  // Shared by the provider health card and the provider comparison card.
  const [providers, providersLoading] = useAsync(() => DataService.getProviders(), [refreshKeys.providers], { enabled: ready, onError });
  // Shared by the transaction analytics and volume charts.
  const [series] = useAsync(() => DataService.getTransactionSeries(chartPeriod), [chartPeriod, refreshKeys.charts], { enabled: ready, onError });

  return (
    <section className="view" id="view-dashboard" hidden={hidden}>
      <div className="page-head">
        <div>
          <h1>Welcome back, Admin! <span className="wave" aria-hidden="true">👋</span></h1>
          <p>Here’s an overview of your payment gateway system.</p>
        </div>
        <RangeSelect />
      </div>

      <KpiGrid />
      <QuickActions />

      <div className="row row--2">
        <ProvidersHealthCard providers={providers} loading={providersLoading} />
        <TransactionAnalyticsCard series={series} />
      </div>

      <div className="row row--visuals">
        <VolumeCard series={series} />
        <PaymentDistributionCard />
        <ProviderComparisonCard providers={providers} />
        <DailyActivityCard />
      </div>

      <div className="row row--3">
        <SmartRoutingCard />
        <MerchantStatsCard />
        <RiskAlertsCard />
      </div>

      <div className="row row--4">
        <RecentActivityCard />
        <AuditLogCard />
      </div>
    </section>
  );
}
