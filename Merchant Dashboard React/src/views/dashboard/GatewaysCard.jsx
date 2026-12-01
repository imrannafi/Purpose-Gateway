import { useEffect, useRef, useState } from "react";
import api from "../../services/api.js";
import { dtDate } from "../../lib/format.js";
import { useNav } from "../../hooks/index.js";
import { useAppData } from "../../context/AppDataContext.jsx";
import { useModal } from "../../context/ModalContext.jsx";
import Icon from "../../components/ui/Icon.jsx";
import LogoMark from "../../components/ui/LogoMark.jsx";
import StatusBadge from "../../components/ui/StatusBadge.jsx";

const SHOW = 4;

function GatewayLogo({ g }) {
  return (
    <span className="gw__logo">
      <LogoMark code={g.code} logoUrl={g.logo_url} />
      <span className={"gw__status " + (g.status === "active" ? "" : "is-warn")}></span>
    </span>
  );
}

function GatewayDetails({ g }) {
  const active = g.status === "active";
  return (
    <>
      <div className="success-box" style={{ paddingTop: 0 }}>
        <div className="success-box__icon" style={{ background: "var(--surface-2)" }}><span className="gw__logo" style={{ width: 40, height: 40 }}><LogoMark code={g.code} /></span></div>
      </div>
      <dl className="kv">
        <dt>Status</dt><dd><StatusBadge tone={active ? "success" : "pending"}>{active ? "Active" : "Pending"}</StatusBadge></dd>
        <dt>Method</dt><dd>{g.method_code.replace("_", " ")}</dd>
        <dt>Environment</dt><dd>{g.environment}</dd>
        <dt>Connected</dt><dd>{g.connected_at ? dtDate.format(new Date(g.connected_at)) : "Not yet"}</dd>
      </dl>
      <button className="btn btn--ghost btn--block" data-close>Close</button>
    </>
  );
}

function AllGateways({ list }) {
  return (
    <>
      <ul className="gw-list" style={{ gridTemplateColumns: "repeat(3,minmax(0,1fr))", marginBottom: 18 }}>
        {list.map((g) => <li key={g.code}><div className="gw"><GatewayLogo g={g} />{g.name}</div></li>)}
      </ul>
      <button className="btn btn--ghost btn--block" data-close>Close</button>
    </>
  );
}

export default function GatewaysCard() {
  const { ready, versions, reportInitError } = useAppData();
  const { openModal } = useModal();
  const nav = useNav();
  const [list, setList] = useState([]);
  const loaded = useRef(false);

  useEffect(() => {
    if (!ready) return;
    const first = !loaded.current;
    api.getConnectedGateways().then((data) => { loaded.current = true; setList(data); })
      .catch((err) => (first ? reportInitError(err) : console.error(err)));
  }, [ready, versions.gateways, reportInitError]);

  const rest = list.slice(SHOW);

  return (
    <article className="card gateways" aria-labelledby="gwTitle">
      <div className="card__head">
        <h2 className="card__title card__title--sm" id="gwTitle">Connected Gateways</h2>
        <a className="view-all" href="#payment-methods" onClick={(e) => nav("payment-methods", e)}>View All <Icon id="i-arrow-right" /></a>
      </div>
      <ul className="gw-list" id="gwList">
        {list.slice(0, SHOW).map((g) => (
          <li key={g.code}>
            <button className="gw" title={`${g.name} · ${g.status === "active" ? "Active" : "Pending activation"}`} onClick={() => openModal(g.name, <GatewayDetails g={g} />)}>
              <GatewayLogo g={g} />
              {g.name}
            </button>
          </li>
        ))}
        {rest.length > 0 && (
          <li><button className="gw gw--more" aria-label={`${rest.length} more gateways: ${rest.map((g) => g.name).join(", ")}`} onClick={() => openModal("All connected gateways", <AllGateways list={list} />)}>+{rest.length}</button></li>
        )}
      </ul>
    </article>
  );
}
