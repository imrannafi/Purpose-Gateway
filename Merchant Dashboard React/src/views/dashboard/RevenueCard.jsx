import { useEffect, useState } from "react";
import api from "../../services/api.js";
import { money, moneyTight, toChartPoints } from "../../lib/format.js";
import { useCountUp } from "../../hooks/index.js";
import { useAppData } from "../../context/AppDataContext.jsx";
import Icon from "../../components/ui/Icon.jsx";
import Dropdown from "../../components/ui/Dropdown.jsx";
import AreaChart from "../../components/charts/AreaChart.jsx";

export const PERIOD_OPTIONS = [
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "this_year", label: "This Year" },
];
const COMPARE = { this_month: "vs last month", last_month: "vs prior month", this_year: "vs last year" };

const formatTick = (v) => { const t = v / 100; return t >= 1e6 ? +(t / 1e6).toFixed(1) + "M" : t >= 1000 ? +(t / 1000).toFixed(1) + "k" : t === 0 ? "0k" : String(t); };

export default function RevenueCard() {
  const { ready, reportInitError } = useAppData();
  const [period, setPeriod] = useState("this_month");
  const [data, setData] = useState(null); // { series, options }
  const total = useCountUp(data ? data.series.total_minor : null, data);

  useEffect(() => {
    if (!ready) return;
    const first = !data;
    api.getRevenueSeries(period).then((series) => {
      const points = toChartPoints(series);
      const label = PERIOD_OPTIONS.find((o) => o.value === period).label;
      setData({
        series,
        options: {
          points,
          formatValue: (v) => moneyTight(v),
          formatTick,
          defaultIndex: Math.round((points.length - 1) * 0.75),
          ariaLabel: `Revenue ${label}: total ${money(series.total_minor)}. Use left and right arrow keys to inspect each ${series.granularity}.`,
        },
      });
    }).catch((err) => (first ? reportInitError(err) : console.error(err)));
  }, [ready, period]); // eslint-disable-line react-hooks/exhaustive-deps

  const up = data ? data.series.change_pct >= 0 : true;

  return (
    <article className="card revenue" aria-labelledby="revTitle">
      <div className="card__head">
        <h2 className="card__title" id="revTitle"><Icon id="i-bars-solid" className="card__title-icon card__title-icon--blue" />Revenue Overview</h2>
        <Dropdown
          popKey="period"
          buttonClassName="select-btn"
          buttonId="periodBtn"
          menuId="periodMenu"
          menuClassName="menu menu--right"
          options={PERIOD_OPTIONS}
          value={period}
          onSelect={setPeriod}
          focusOnSelect
          renderTrigger={(label) => <><span id="periodLabel">{label}</span><Icon id="i-chevron-down" /></>}
        />
      </div>
      <div className="revenue__headline">
        <span className="revenue__total" id="revTotal">{money(total)}</span>
        <span className={"chip " + (up ? "chip--up" : "chip--down")} id="revChange">
          <Icon id={up ? "i-arrow-up" : "i-arrow-down"} />
          {data
            ? <><b>{Math.abs(data.series.change_pct).toFixed(1)}%</b> <span>{COMPARE[data.series.period]}</span></>
            : <><b>0%</b> <span id="revCompare">vs last month</span></>}
        </span>
      </div>
      <AreaChart id="revenueChart" ariaLabel="Revenue over time" options={data && data.options} setInitialAriaLabel />
    </article>
  );
}
