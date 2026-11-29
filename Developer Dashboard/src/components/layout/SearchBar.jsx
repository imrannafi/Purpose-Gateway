import { useEffect, useRef, useState } from "react";
import Icon from "../common/Icon";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";

const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function Highlight({ text, q }) {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (!q || i < 0) return text;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

export default function SearchBar() {
  const { openView, refs } = usePortal();
  const [value, setValue] = useState("");
  const [results, setResults] = useState([]);
  const [active, setActive] = useState(-1);
  const [shownQ, setShownQ] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const timer = useRef(null);
  const input = refs.searchInput;

  // Ctrl/⌘ + K focuses the search; clicks elsewhere close the results.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current.focus();
        input.current.select();
      }
    };
    const onClick = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
      clearTimeout(timer.current);
    };
  }, [input]);

  const show = (q) => { setShownQ(q); setOpen(!!q.trim()); };

  const onChange = (e) => {
    const q = e.target.value;
    setValue(q);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      api.search(q).then((r) => {
        setResults(r);
        setActive(r.length ? 0 : -1);
        show(q);
      });
    }, 120);
  };

  const choose = (i) => {
    const r = results[i];
    if (!r) return;
    setOpen(false);
    input.current.blur();
    openView("docs", r.slug);
  };

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!results.length) return;
      setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
      show(value);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(active);
    } else if (e.key === "Escape") {
      setValue("");
      setOpen(false);
      input.current.blur();
    }
  };

  return (
    <div className="search" id="search" ref={wrapRef}>
      <Icon id="i-search" className="search__icon" />
      <input
        id="searchInput"
        ref={input}
        type="search"
        autoComplete="off"
        placeholder="Search documentation, endpoints..."
        aria-label="Search documentation and endpoints"
        aria-controls="searchResults"
        value={value}
        onChange={onChange}
        onFocus={() => { if (value.trim()) show(value); }}
        onKeyDown={onKeyDown}
      />
      <kbd className="search__kbd" id="searchKbd">{IS_MAC ? "(⌘ + K)" : "(Ctrl + K)"}</kbd>
      <div className="search__results" id="searchResults" role="listbox" hidden={!open}>
        {!results.length ? (
          <div className="search__empty">No results for “{shownQ}”</div>
        ) : results.map((r, i) => (
          <div
            key={r.slug}
            className={"search__item" + (i === active ? " is-active" : "")}
            role="option"
            data-i={i}
            aria-selected={i === active ? "true" : "false"}
            onMouseDown={(e) => { e.preventDefault(); choose(i); }}
          >
            {r.kind === "endpoint"
              ? <span className={"search__tag search__tag--" + r.method.toLowerCase()}>{r.method}</span>
              : <span className="search__tag search__tag--guide">GUIDE</span>}
            <div><strong><Highlight text={r.title} q={shownQ} /></strong><small><Highlight text={r.path} q={shownQ} /></small></div>
          </div>
        ))}
      </div>
    </div>
  );
}
