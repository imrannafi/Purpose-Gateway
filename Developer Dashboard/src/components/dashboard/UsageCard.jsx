import { useEffect, useState } from "react";
import Icon from "../common/Icon";
import CardHead from "../common/CardHead";
import Select from "../common/Select";
import UsageChart from "./UsageChart";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { fmtCompact, fmtMs } from "../../lib/format";

const RANGES = [["7d", "Last 7 Days"], ["30d", "Last 30 Days"], ["90d", "Last 90 Days"]];

function Stat({ stat, icon, tone, value, label, labelDot }) {
  return (
    <div className="stat">
      <div className="stat__value"><Icon id={icon} className={"icon--" + tone} /><span data-stat={stat}>{value}</span></div>
      <div className="stat__label">{labelDot && <span className="dot dot--pink"></span>}{label}</div>
    </div>
  );
}

export default function UsageCard() {
  const { ready, range, setRange, sandbox } = usePortal();
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!ready) return undefined;
    let alive = true;
    setLoading(true);
    Promise.all([api.getUsageSummary(range), api.getUsageDaily(range)]).then(([s, daily]) => {
      if (!alive) return;
      setSummary(s);
      setRows(daily);
      setLoading(false);
    }).catch((err) => {
      console.error(err);
      if (!alive) return;
      setSummary(null);
      setRows([]);
      setLoading(false);
    });
    return () => { alive = false; };
  }, [ready, range, sandbox]);

  return (
    <article className="card card--usage" id="analytics" aria-labelledby="usageTitle">
      <CardHead icon="i-chart" iconClass="icon--fill" titleId="usageTitle" title="API Usage Overview">
        <Select id="rangeSelect" aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value)} options={RANGES} />
      </CardHead>
      <div className="stats" id="usageStats">
        <Stat stat="total" icon="i-arrow-up" tone="blue" value={summary ? fmtCompact(summary.total_requests) : "—"} label="Total Requests" />
        <Stat stat="success" icon="i-arrow-up" tone="green" value={summary && summary.success_rate != null ? summary.success_rate + "%" : "—"} label="Success Rate" />
        <Stat stat="latency" icon="i-clock" tone="purple" value={summary && summary.avg_response_ms != null ? fmtMs(summary.avg_response_ms) : "—"} label="Avg Response" />
        <Stat stat="error" icon="i-arrow-down" tone="red" value={summary && summary.error_rate != null ? summary.error_rate + "%" : "—"} label="Error Rate" labelDot />
      </div>
      <UsageChart rows={rows} loading={loading} />
    </article>
  );
}
