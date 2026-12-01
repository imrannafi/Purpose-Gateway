import { useCallback, useRef, useState } from "react";
import api from "../services/api.js";
import { money, moneyTight, nf0, toChartPoints } from "../lib/format.js";
import { useViewLoader } from "../hooks/index.js";
import { useAppData } from "../context/AppDataContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Dropdown from "../components/ui/Dropdown.jsx";
import Icon from "../components/ui/Icon.jsx";
import AreaChart from "../components/charts/AreaChart.jsx";
import { PERIOD_OPTIONS } from "./dashboard/RevenueCard.jsx";

const ANALYTICS_PERIOD_LABEL = { this_month: "This Month", last_month: "Last Month", this_year: "This Year" };
const formatTick = (v) => { const amount = v / 100; return amount >= 1e6 ? +(amount / 1e6).toFixed(1) + "M" : amount >= 1000 ? +(amount / 1000).toFixed(1) + "k" : String(amount); };

export default function AnalyticsView({ active }) {
  const { ready } = useAppData();
  const { toast } = useToast();
  const [period, setPeriod] = useState("this_month");
  const periodRef = useRef(period);
  const [data, setData] = useState(null); // { summary, methodRows, maxMethod, chart }

  const load = useCallback(async () => {
    const currentPeriod = periodRef.current;
    try {
      const [summary, revenue, txResult] = await Promise.all([
        api.getDashboardSummary("last_30_days"),
        api.getRevenueSeries(currentPeriod),
        api.listTransactions({ page: 1, page_size: 10000 }),
      ]);
      const successful = txResult.data.filter((tx) => tx.status === "success" || tx.status === "refunded" || tx.status === "partially_refunded");
      const methods = successful.reduce((acc, tx) => {
        const key = tx.provider_name || tx.provider_code;
        acc[key] = (acc[key] || 0) + tx.amount_minor;
        return acc;
      }, {});
      const methodRows = Object.entries(methods).sort((a, b) => b[1] - a[1]);
      const points = toChartPoints(revenue);
      setData({
        summary,
        methodRows,
        maxMethod: methodRows.length ? methodRows[0][1] : 0,
        chart: {
          points,
          formatValue: moneyTight,
          formatTick,
          defaultIndex: Math.max(0, Math.round((points.length - 1) * 0.75)),
          ariaLabel: `Revenue trend: ${ANALYTICS_PERIOD_LABEL[currentPeriod]}`,
        },
      });
    } catch (err) {
      console.error(err);
      toast("Couldn't load analytics.", "error");
    }
  }, [toast]);

  useViewLoader(active, load, ready);

  const onPeriod = (value) => { periodRef.current = value; setPeriod(value); load(); };

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="analytics" aria-label="Analytics">
      <div className="stats-grid" id="analyticsStats">
        {data && <>
          <article className="card stat-card"><span className="eyebrow">Revenue · last 30 days</span><strong>{money(data.summary.total_revenue_minor)}</strong></article>
          <article className="card stat-card"><span className="eyebrow">Successful payment rate</span><strong>{data.summary.success_rate_pct.toFixed(1)}%</strong></article>
          <article className="card stat-card"><span className="eyebrow">Transactions · last 30 days</span><strong>{nf0.format(data.summary.total_transactions)}</strong></article>
          <article className="card stat-card"><span className="eyebrow">Failed payments</span><strong>{nf0.format(data.summary.failed_payments)}</strong></article>
        </>}
      </div>
      <div className="analytics-grid">
        <article className="card">
          <div className="card__head"><div><h2 className="card__title">Revenue trend</h2><p className="muted section-hint">Daily volume for the selected period.</p></div>
            <Dropdown
              popKey="analytics-period"
              buttonClassName="select-btn"
              buttonId="analyticsPeriodBtn"
              menuId="analyticsPeriodMenu"
              menuClassName="menu menu--right"
              options={PERIOD_OPTIONS}
              value={period}
              onSelect={onPeriod}
              renderTrigger={(label) => <><span id="analyticsPeriodLabel">{label}</span><Icon id="i-chevron-down" /></>}
            />
          </div>
          <AreaChart id="analyticsChart" className="chart analytics-chart" ariaLabel="Revenue trend" options={data && data.chart} />
        </article>
        <article className="card">
          <div className="card__head"><div><h2 className="card__title">Payment methods</h2><p className="muted section-hint">Successful payments in your transaction history.</p></div></div>
          <ul className="breakdown-list" id="methodBreakdown">
            {data && (data.methodRows.length ? data.methodRows.map(([name, value]) => (
              <li key={name} className="breakdown-item"><div className="breakdown-item__head"><strong>{name}</strong><span>{money(value)}</span></div>
                <div className="breakdown-bar"><span style={{ width: `${data.maxMethod ? Math.max(4, value / data.maxMethod * 100) : 0}%` }}></span></div></li>
            )) : <li className="muted">No successful payments to summarize yet.</li>)}
          </ul>
        </article>
      </div>
    </section>
  );
}
