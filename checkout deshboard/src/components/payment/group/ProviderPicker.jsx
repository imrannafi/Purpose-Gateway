import { useEffect, useRef } from "react";
import { cx } from "../../../lib/format.js";
import LogoTile from "../../common/LogoTile.jsx";

/** Mobile banking provider listbox for one contributor row. */
export default function ProviderPicker({ index, providers, value, open, hasError, onToggle, onPick, onClose }) {
  const btnRef = useRef(null);
  const listRef = useRef(null);
  const current = providers.find((p) => p.code === value) || null;

  // Focus the selected (or first) option on open; focus returns to the button after a pick/Escape.
  useEffect(() => {
    if (open) (listRef.current.querySelector('[aria-selected="true"]') || listRef.current.querySelector("li"))?.focus();
  }, [open]);

  const pick = (code) => { onPick(code); btnRef.current.focus(); };

  const onKeyDown = (e) => {
    const li = e.target.closest("li");
    if (!li) return;
    const items = Array.from(listRef.current.querySelectorAll("li"));
    const i = items.indexOf(li);
    if (e.key === "ArrowDown") { e.preventDefault(); items[Math.min(items.length - 1, i + 1)].focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[Math.max(0, i - 1)].focus(); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(li.dataset.code); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(); btnRef.current.focus(); }
    else if (e.key === "Tab") onClose();
  };

  return (
    <div className="contrib__field contrib__provider pp">
      <button
        ref={btnRef}
        type="button"
        className={cx("pp__btn", hasError && "has-error")}
        aria-haspopup="listbox"
        aria-expanded={open ? "true" : "false"}
        aria-label={`Contributor ${index + 1} mobile banking provider`}
        onClick={onToggle}
      >
        {current
          ? <><LogoTile provider={current} className="pp__logo" /><span className="pp__name">{current.name}</span></>
          : <span className="pp__placeholder">Select provider</span>}
        <svg className="pp__chev"><use href="#i-chevron-down" /></svg>
      </button>
      <ul className="pp__list" role="listbox" hidden={!open} ref={listRef} onKeyDown={onKeyDown}>
        {open && providers.map((p) => (
          <li key={p.code} role="option" tabIndex={-1} aria-selected={p.code === value} data-code={p.code} onClick={() => pick(p.code)}>
            <LogoTile provider={p} className="pp__logo" /><span>{p.name}</span>
            {p.code === value && <svg className="pp__tick"><use href="#i-check" /></svg>}
          </li>
        ))}
      </ul>
    </div>
  );
}
