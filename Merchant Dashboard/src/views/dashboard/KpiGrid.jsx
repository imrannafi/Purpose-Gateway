import { useEffect, useRef, useState } from "react";
import api from "../../services/api.js";
import { moneyTight, nf0 } from "../../lib/format.js";
import { useCountUp } from "../../hooks/index.js";
import { useAppData } from "../../context/AppDataContext.jsx";
import Icon from "../../components/ui/Icon.jsx";
import Sparkline from "../../components/charts/Sparkline.jsx";

const KPI_DEF = [
  { key: "revenue", label: "Total Revenue", tone: "blue", icon: "i-wallet", color: "#2b5cf6", value: (s) => s.total_revenue_minor, fmt: (v) => moneyTight(v).replace("৳", "৳ "), delta: (s) => s.revenue_change_pct, higherIsBetter: true },
  { key: "success_rate", label: "Success Rate", tone: "green", icon: "i-check", color: "#22c55e", value: (s) => s.success_rate_pct, fmt: (v) => v.toFixed(1) + "%", delta: (s) => s.success_rate_change_pct, higherIsBetter: true },
  { key: "transactions", label: "Total Transactions", tone: "purple", icon: "i-swap", color: "#8b5cf6", value: (s) => s.total_transactions, fmt: (v) => nf0.format(v), delta: (s) => s.transactions_change_pct, higherIsBetter: true },
  { key: "failed", label: "Failed Payments", tone: "red", icon: "i-alert", color: "#f05252", value: (s) => s.failed_payments, fmt: (v) => nf0.format(v), delta: (s) => s.failed_change_pct, higherIsBetter: false },
];

function KpiCard({ def, summary }) {
  const d = def.delta(summary);
  const good = def.higherIsBetter ? d >= 0 : d <= 0;
  const value = useCountUp(def.value(summary), summary);
  return (
    <article className={`card kpi kpi--${def.tone}`}>
      <div className="kpi__icon"><span><Icon id={def.icon} /></span></div>
      <div className="kpi__body">
        <h3 className="kpi__label">{def.label}</h3>
        <p className="kpi__value" data-kpi={def.key}>{def.fmt(value)}</p>
        <p className={`kpi__delta ${good ? "is-good" : "is-bad"}`} aria-label={`${d >= 0 ? "Up" : "Down"} ${Math.abs(d)} percent versus previous period`}>
          <Icon id={d >= 0 ? "i-arrow-up" : "i-arrow-down"} />{Math.abs(d).toFixed(1)}%
        </p>
      </div>
      <Sparkline className="kpi__spark" values={summary.sparklines[def.key]} color={def.color} />
    </article>
  );
}

export default function KpiGrid({ range }) {
  const { ready, reportInitError } = useAppData();
  const [state, setState] = useState(null); // { summary, n }
  const loaded = useRef(false);

  useEffect(() => {
    if (!ready) return undefined;
    let stale = false;
    const first = !loaded.current;
    api.getDashboardSummary(range).then((summary) => {
      if (stale) return;
      setState((s) => ({ summary, n: (s ? s.n : 0) + 1 }));
      loaded.current = true;
    }).catch((err) => (first ? reportInitError(err) : console.error(err)));
    return () => { stale = true; };
  }, [ready, range]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="kpi-grid" id="kpiGrid" aria-live="polite">
      {state
        ? KPI_DEF.map((def) => <KpiCard key={`${state.n}-${def.key}`} def={def} summary={state.summary} />)
        : [0, 1, 2, 3].map((i) => <div key={i} className="card kpi skeleton"></div>)}
    </div>
  );
}
