import Icon from '../../components/common/Icon.jsx';
import AreaChart from '../../components/charts/AreaChart.jsx';
import { Menu, useMenuTrigger } from '../../components/layout/Dropdown.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { cssVar, nfIN } from '../../lib/format.js';
import { CHART_LABELS } from '../../lib/labels.js';

const TX_LABEL = 'Line chart comparing successful and failed transactions';
const VOLUME_LABEL = 'Transaction volume in BDT over the selected period';

/** "Transaction Analytics" card: successful vs failed transactions. */
export function TransactionAnalyticsCard({ series }) {
  const { chartPeriod, setChartPeriod, closeMenus } = useApp();
  const trigger = useMenuTrigger('chartRange');
  let chart = null;
  if (series) {
    const maxTransactions = Math.max(1000, Math.ceil(Math.max(...series.map((day) => day.successful)) / 1000) * 1000);
    const maxFailed = Math.max(10, Math.ceil(Math.max(...series.map((day) => day.failed)) / 10) * 10);
    chart = {
      lines: [
        { key: 'successful', name: 'Successful', color: cssVar('--series-success'), fill: true, fillOpacity: 0.22, width: 2.4 },
        { key: 'failed', name: 'Failed', color: cssVar('--series-failed'), fill: true, fillOpacity: 0.12, axis: 'right' },
      ],
      options: {
        yMax: maxTransactions,
        yTicks: [0, maxTransactions * .25, maxTransactions * .5, maxTransactions * .75, maxTransactions],
        rightYMax: maxFailed,
        rightYTicks: [0, maxFailed * .25, maxFailed * .5, maxFailed * .75, maxFailed],
        format: (value) => value >= 1000 ? `${(value / 1000).toFixed(value % 1000 ? 1 : 0)}k` : nfIN.format(Math.round(value)),
      },
    };
  }
  return (
    <article className="card" id="analyticsCard">
      <header className="card__head">
        <h2><Icon name="bars" className="h-ico h-ico--blue" />Transaction Analytics</h2>
        <div className="dropdown">
          <button className="select-btn" id="chartRangeBtn" {...trigger}><span id="chartRangeLabel">{CHART_LABELS[chartPeriod]}</span><Icon name="chevron" className="chev" /></button>
          <Menu id="chartRangeMenu" menuId="chartRange" className="menu menu--right">
            {Object.entries(CHART_LABELS).map(([period, label]) => (
              <button key={period} className={chartPeriod === period ? 'is-selected' : undefined} onClick={() => { setChartPeriod(period); closeMenus(); }}>{label}</button>
            ))}
          </Menu>
        </div>
      </header>
      <div className="legend">
        <span><i style={{ '--c': 'var(--series-success)' }} />Successful</span>
        <span><i style={{ '--c': 'var(--series-failed)' }} />Failed (right scale)</span>
      </div>
      {chart
        ? <AreaChart id="txChart" data={series} series={chart.lines} options={chart.options} ariaLabel={TX_LABEL} />
        : <div className="chart" id="txChart" role="img" aria-label={TX_LABEL} />}
    </article>
  );
}

/** "Transaction Volume Over Time" card. */
export function VolumeCard({ series }) {
  const maxVolume = series ? Math.ceil(Math.max(...series.map((day) => day.volume)) / 1000000) * 1000000 : 0;
  return (
    <article className="card">
      <header className="card__head"><h2><Icon name="dollar" className="h-ico h-ico--blue" />Transaction Volume Over Time</h2></header>
      <div className="legend"><span><i style={{ '--c': 'var(--primary)' }} />Volume (BDT)</span></div>
      {series
        ? (
          <AreaChart
            className="chart chart--compact"
            id="volumeChart"
            data={series}
            series={[{ key: 'volume', name: 'Volume', color: cssVar('--primary'), fill: true, fillOpacity: 0.2, width: 2.4 }]}
            options={{ yMax: maxVolume, yTicks: [0, maxVolume * .25, maxVolume * .5, maxVolume * .75, maxVolume], format: (value) => `৳${(value / 1000000).toFixed(1)}m` }}
            ariaLabel={VOLUME_LABEL}
          />
        )
        : <div className="chart chart--compact" id="volumeChart" role="img" aria-label={VOLUME_LABEL} />}
    </article>
  );
}
