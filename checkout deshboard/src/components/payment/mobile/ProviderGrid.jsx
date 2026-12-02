import { useRef, useState } from "react";
import LogoTile from "../../common/LogoTile.jsx";

const REASON_LABEL = { integration_pending: "Integration pending", disabled: "Unavailable", not_supported: "Not available" };

/** Step 1 of mobile banking: searchable provider grid (from payment_providers, with live availability). */
export default function ProviderGrid({ providers, selected, onChoose }) {
  const [query, setQuery] = useState("");
  const gridRef = useRef(null);
  const q = query.trim().toLowerCase();
  const matches = (p) => !q || [p.name, p.name_bn, p.operator_name, p.code].join(" ").toLowerCase().includes(q);
  const shown = providers.filter(matches).length;

  const onKeyDown = (e) => {
    const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!keys[e.key]) return;
    const cards = Array.from(gridRef.current.querySelectorAll(".mfs-card:not([hidden]):not([disabled])"));
    const i = cards.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    cards[(i + keys[e.key] + cards.length) % cards.length].focus();
  };

  return (
    <>
      <div className="mfs-search" id="mfsSearchWrap" hidden={providers.length <= 6}>
        <svg className="mfs-search__icon"><use href="#i-search" /></svg>
        <input
          type="search" id="mfsSearch" placeholder="Search provider or bank" aria-label="Search mobile banking providers"
          autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="mfs-grid" id="mfsGrid" role="radiogroup" aria-label="Mobile banking provider" ref={gridRef} onKeyDown={onKeyDown}>
        {providers.map((p, i) => (
          <button
            key={p.code}
            type="button"
            className={"mfs-card" + (p.code === selected ? " is-picked" : "") + (p.available ? "" : " is-unavailable")}
            role="radio"
            aria-checked={p.code === selected}
            disabled={!p.available}
            data-code={p.code}
            style={{ "--i": i }}
            hidden={!matches(p)}
            onClick={() => onChoose(p.code)}
          >
            <LogoTile provider={p} className="mfs-card__logo" />
            <span className="mfs-card__name">{p.name}</span>
            <span className="mfs-card__bank">{p.available ? p.operator_name : REASON_LABEL[p.reason] ?? "Unavailable"}</span>
            <span className="mfs-card__check" aria-hidden="true"><svg><use href="#i-check" /></svg></span>
          </button>
        ))}
      </div>
      <p className="mfs-empty" id="mfsEmpty" hidden={shown > 0}>No provider matches your search.</p>
    </>
  );
}
