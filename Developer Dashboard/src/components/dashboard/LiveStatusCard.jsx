import CardHead from "../common/CardHead";
import { usePortal } from "../../context/PortalContext";

const STATUS_LABEL = { operational: "Operational", degraded: "Degraded", partial_outage: "Partial Outage", major_outage: "Major Outage", maintenance: "Maintenance" };

function CheckIcon() {
  return (
    <svg className="status-row__icon" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="11" fill="#22c55e" />
      <path d="m7 12.5 3.2 3L17 9" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function WarnIcon() {
  return (
    <svg className="status-row__icon" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="11" fill="#f59e0b" />
      <path d="M12 7v6M12 16.5v.5" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24">
      <path fill="currentColor" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <path d="m9 12 2 2 4-4" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function LiveStatusCard() {
  const { status } = usePortal();
  const services = status ? status.services : [];
  const allOk = services.every((s) => s.current_status === "operational");

  return (
    <article className="card card--status" id="status" aria-labelledby="statusTitle">
      <CardHead
        icon="i-activity"
        titleId="statusTitle"
        title="Live Status"
        action={<span className="chip chip--green" id="statusBadge"><span className="dot dot--green"></span><span>{!status ? "Checking" : allOk ? "All Systems Operational" : "Some Systems Degraded"}</span></span>}
        subtitleId="statusSubtitle"
        subtitle={!status ? "Checking services…" : allOk ? "Our services are running smoothly." : "We're investigating an issue."}
      />
      <div className="status__body">
        <ul className="status-list" id="statusList">
          {services.map((s) => {
            const ok = s.current_status === "operational";
            const mod = ok ? "" : s.current_status.indexOf("outage") !== -1 ? " status-row--outage" : " status-row--degraded";
            return (
              <li key={s.id} className={"status-row" + mod}>
                {ok ? <CheckIcon /> : <WarnIcon />}
                <span className="status-row__name">{s.name}</span>
                <span className="status-row__state"><span className="dot dot--green"></span>{STATUS_LABEL[s.current_status] || s.current_status}</span>
              </li>
            );
          })}
        </ul>
        <div className="uptime">
          <span className="uptime__icon"><ShieldIcon /></span>
          <div>
            <div className="uptime__value"><span id="uptimeValue">{status && status.uptime_30d != null ? status.uptime_30d + "%" : "—"}</span> Uptime</div>
            <div className="uptime__label">{status && status.uptime_30d == null ? "No uptime data yet" : "Last 30 Days"}</div>
          </div>
        </div>
      </div>
    </article>
  );
}
