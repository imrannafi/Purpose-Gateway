import { useEffect, useRef, useState } from 'react';
import Icon from '../common/Icon.jsx';
import DataService from '../../services/dataService.js';
import { useApp } from '../../context/AppContext.jsx';

const SHORTCUT_LABEL = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘K' : 'Ctrl K';

/** Global search with keyboard navigation (Ctrl/⌘ + K to focus). */
export default function GlobalSearch() {
  const { toast } = useApp();
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [focusIdx, setFocusIdx] = useState(-1);

  const doSearch = async (value) => {
    const found = await DataService.search(value);
    setResults(found);
    setFocusIdx(-1);
    setOpen(Boolean(inputRef.current?.value.trim()));
  };

  const pick = (index) => {
    const result = results[index];
    if (!result) return;
    setOpen(false);
    setQuery('');
    inputRef.current.blur();
    window.location.hash = result.page;
    toast(`Opened ${result.type.toLowerCase()}: ${result.label}`);
  };

  const onKeyDown = (event) => {
    const count = results.length;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setFocusIdx((current) => (current + (event.key === 'ArrowDown' ? 1 : -1) + count) % (count || 1));
    } else if (event.key === 'Enter') {
      pick(focusIdx < 0 ? 0 : focusIdx);
    } else if (event.key === 'Escape') {
      setOpen(false);
      inputRef.current.blur();
    }
  };

  useEffect(() => {
    const onKey = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); inputRef.current.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <label className="search" htmlFor="globalSearch">
      <Icon name="search" />
      <input
        ref={inputRef}
        id="globalSearch"
        type="search"
        placeholder="Search anything... (e.g. merchant, transaction, rule)"
        autoComplete="off"
        value={query}
        onChange={(event) => { setQuery(event.target.value); doSearch(event.target.value); }}
        onFocus={(event) => { if (event.target.value) doSearch(event.target.value); }}
        onKeyDown={onKeyDown}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
      />
      <kbd>{SHORTCUT_LABEL}</kbd>
      <div
        className="search__results"
        id="searchResults"
        role="listbox"
        hidden={!open}
        onMouseDown={(event) => {
          const button = event.target.closest('button');
          if (button) { event.preventDefault(); pick(Number(button.dataset.i)); }
        }}
      >
        {results.length
          ? results.map((result, i) => (
            <button key={`${result.page}-${result.label}`} type="button" role="option" data-i={i} className={i === focusIdx ? 'is-focus' : undefined}>
              <Icon name="search" /><span>{result.label}</span><small>{result.type}</small>
            </button>
          ))
          : <div className="empty-row">No results found</div>}
      </div>
    </label>
  );
}
