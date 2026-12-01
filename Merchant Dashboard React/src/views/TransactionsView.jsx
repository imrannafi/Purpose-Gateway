import { useCallback, useEffect, useRef, useState } from "react";
import api from "../services/api.js";
import { downloadCsv, toCsv, today } from "../lib/csv.js";
import { useDebouncedCallback, usePolling, useViewLoader } from "../hooks/index.js";
import { useAppData } from "../context/AppDataContext.jsx";
import { useRoute } from "../context/RouteContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/ui/Icon.jsx";
import SearchInput from "../components/ui/SearchInput.jsx";
import SegmentedFilter from "../components/ui/SegmentedFilter.jsx";
import { TransactionsTable } from "../components/TransactionRow.jsx";

const PAGE_SIZE = 10;
const TX_REFRESH_MS = 15000;

const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "success", label: "Success" },
  { value: "pending", label: "Pending" },
  { value: "failed", label: "Failed" },
  { value: "refunded", label: "Refunded" },
];

const METHOD_OPTIONS = [
  ["all", "All methods"], ["bkash", "bKash"], ["nagad", "Nagad"], ["rocket", "Rocket"], ["upay", "Upay"],
  ["visa", "Visa"], ["mastercard", "Mastercard"], ["bank", "Bank Transfer"],
];

const EMPTY_FILTERS = { dateFrom: "", dateTo: "", amountMin: "", amountMax: "", method: "all", duplicatesOnly: false };

function toApiFilters(f) {
  return {
    date_from: f.dateFrom || undefined,
    date_to: f.dateTo || undefined,
    min_amount_minor: f.amountMin === "" ? undefined : Math.round(Number(f.amountMin) * 100),
    max_amount_minor: f.amountMax === "" ? undefined : Math.round(Number(f.amountMax) * 100),
    method: f.method,
    duplicates_only: f.duplicatesOnly,
  };
}

function validateFilters(filters) {
  if (filters.date_from && filters.date_to && filters.date_from > filters.date_to) return "Start date must be on or before end date.";
  if (filters.min_amount_minor != null && (!Number.isFinite(filters.min_amount_minor) || filters.min_amount_minor < 0)) return "Enter a valid minimum amount.";
  if (filters.max_amount_minor != null && (!Number.isFinite(filters.max_amount_minor) || filters.max_amount_minor < 0)) return "Enter a valid maximum amount.";
  if (filters.min_amount_minor != null && filters.max_amount_minor != null && filters.min_amount_minor > filters.max_amount_minor) return "Minimum amount can't exceed maximum amount.";
  return "";
}

export default function TransactionsView({ active }) {
  const { ready, versions } = useAppData();
  const { tick } = useRoute();
  const { toast } = useToast();

  // Query state lives in refs (read by polling / queued refreshes) and is mirrored into React state for rendering.
  const query = useRef({ search: "", status: "all", page: 1 });
  const filtersRef = useRef(EMPTY_FILTERS);
  const [searchText, setSearchText] = useState("");
  const [status, setStatus] = useState("all");
  const [filters, setFilters] = useState(EMPTY_FILTERS);

  const [result, setResult] = useState(null); // { rows, total, page, pages }
  const [filterError, setFilterError] = useState("");
  const [liveStatus, setLiveStatus] = useState("Live status refresh is on while this page is open.");
  const [lastUpdated, setLastUpdated] = useState("—");

  const req = useRef(0);
  const loading = useRef(false);
  const queued = useRef(false);

  const load = useCallback(async (quiet = false) => {
    if (loading.current) { queued.current = true; return; }
    const apiFilters = toApiFilters(filtersRef.current);
    const validationError = validateFilters(apiFilters);
    setFilterError(validationError);
    if (validationError) return;
    const my = ++req.current;
    loading.current = true;
    if (!quiet) setLiveStatus("Refreshing transactions…");
    const { search, status: st, page } = query.current;
    try {
      const res = await api.listTransactions({ search, status: st, page, page_size: PAGE_SIZE, ...apiFilters });
      if (my !== req.current) return;
      const pages = Math.max(1, Math.ceil(res.total / PAGE_SIZE));
      if (query.current.page > pages) {
        query.current.page = pages;
        loading.current = false;
        load(quiet);
        return;
      }
      setResult({ rows: res.data, total: res.total, page: query.current.page, pages });
      setLastUpdated(new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date()));
      setLiveStatus("Live updates · status checked every 15 seconds while this page is open.");
    } catch (err) {
      console.error(err);
      setLiveStatus("Couldn't refresh transactions. Will retry automatically.");
      if (!quiet) toast(err.message || "Couldn't load transactions.", "error");
    } finally {
      loading.current = false;
      if (queued.current) {
        queued.current = false;
        load(true);
      }
    }
  }, [toast]);

  useViewLoader(active, () => load(), ready);
  usePolling(active, () => load(true), TX_REFRESH_MS, tick);

  // A refund elsewhere refreshes this list while it's open.
  const seenVersion = useRef(versions.transactions);
  useEffect(() => {
    if (seenVersion.current === versions.transactions) return;
    seenVersion.current = versions.transactions;
    if (active) load();
  }, [versions.transactions, active, load]);

  const applyFilters = () => { query.current.page = 1; load(); };

  const updateFilter = (patch) => {
    filtersRef.current = { ...filtersRef.current, ...patch };
    setFilters(filtersRef.current);
    applyFilters();
  };

  const debouncedSearch = useDebouncedCallback((value) => {
    query.current.search = value;
    query.current.page = 1;
    load();
  }, 220);

  const onSearch = (value) => { setSearchText(value); debouncedSearch(value); };

  const onStatus = (value) => {
    setStatus(value);
    query.current.status = value;
    query.current.page = 1;
    load();
  };

  const clearFilters = () => {
    filtersRef.current = EMPTY_FILTERS;
    setFilters(EMPTY_FILTERS);
    setSearchText("");
    setStatus("all");
    query.current.search = "";
    query.current.status = "all";
    applyFilters();
  };

  const goPage = (delta) => {
    query.current.page = delta < 0 ? Math.max(1, query.current.page - 1) : query.current.page + 1;
    load();
  };

  const exportCsv = async () => {
    try {
      const apiFilters = toApiFilters(filtersRef.current);
      const validationError = validateFilters(apiFilters);
      if (validationError) {
        setFilterError(validationError);
        return toast(validationError, "error");
      }
      const { data } = await api.listTransactions({ ...query.current, ...apiFilters, page: 1, page_size: 10000 });
      const head = ["transaction_id", "customer", "amount_bdt", "fee_bdt", "net_bdt", "method", "status", "created_at", "possible_duplicate", "duplicate_of"];
      const rows = data.map((t) => [
        t.public_id, t.customer_name, (t.amount_minor / 100).toFixed(2),
        (t.fee_minor / 100).toFixed(2), (t.net_minor / 100).toFixed(2),
        t.provider_name, t.status, t.created_at, t.is_duplicate ? "yes" : "no", t.duplicate_of || "",
      ]);
      downloadCsv(toCsv([head, ...rows]), `transactions-${today()}.csv`);
      toast(`Exported ${data.length} transactions`);
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't export transactions.", "error");
    }
  };

  const from = result && result.total ? (result.page - 1) * PAGE_SIZE + 1 : 0;

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="transactions" aria-label="All transactions">
      <article className="card">
        <div className="toolbar">
          <SearchInput id="txSearch" placeholder="Search transaction ID or customer" ariaLabel="Search transaction ID or customer name" value={searchText} onChange={onSearch} />
          <SegmentedFilter id="txFilter" ariaLabel="Filter by status" options={STATUS_OPTIONS} value={status} onChange={onStatus} />
          <button className="btn btn--ghost btn--sm" id="txRefresh" type="button" onClick={() => load()}><Icon id="i-swap" />Refresh</button>
          <button className="btn btn--ghost btn--sm" onClick={exportCsv}><Icon id="i-download" />Export CSV</button>
        </div>
        <div className="tx-filters" aria-label="Additional transaction filters">
          <label className="tx-filter-field"><span>Date from</span><input id="txDateFrom" type="date" aria-label="Date from" value={filters.dateFrom} onChange={(e) => updateFilter({ dateFrom: e.target.value })} /></label>
          <label className="tx-filter-field"><span>Date to</span><input id="txDateTo" type="date" aria-label="Date to" value={filters.dateTo} onChange={(e) => updateFilter({ dateTo: e.target.value })} /></label>
          <label className="tx-filter-field"><span>Minimum amount</span><input id="txAmountMin" type="number" min="0" step="0.01" inputMode="decimal" placeholder="৳ Min" aria-label="Minimum transaction amount in taka" value={filters.amountMin} onChange={(e) => updateFilter({ amountMin: e.target.value })} /></label>
          <label className="tx-filter-field"><span>Maximum amount</span><input id="txAmountMax" type="number" min="0" step="0.01" inputMode="decimal" placeholder="৳ Max" aria-label="Maximum transaction amount in taka" value={filters.amountMax} onChange={(e) => updateFilter({ amountMax: e.target.value })} /></label>
          <label className="tx-filter-field"><span>Payment method</span>
            <select id="txMethod" aria-label="Filter by payment method" value={filters.method} onChange={(e) => updateFilter({ method: e.target.value })}>
              {METHOD_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="tx-duplicate-filter"><input id="txDuplicatesOnly" type="checkbox" checked={filters.duplicatesOnly} onChange={(e) => updateFilter({ duplicatesOnly: e.target.checked })} /> Possible duplicates only</label>
          <button className="link-btn tx-clear" id="txClearFilters" type="button" onClick={clearFilters}>Clear filters</button>
        </div>
        <p className="field__error tx-filter-error" id="txFilterError" role="alert">{filterError}</p>
        <div className="tx-live-row"><span id="txLiveStatus" className="muted" role="status">{liveStatus}</span><span className="muted">Last updated: <time id="txLastUpdated">{lastUpdated}</time></span></div>
        <div className="table-wrap">
          <TransactionsTable id="allTable" rows={result && result.rows} emptyText="No transactions match your filters." />
        </div>
        <div className="pager">
          <span id="txCount" className="muted">{result ? `Showing ${from}–${Math.min(result.page * PAGE_SIZE, result.total)} of ${result.total}` : ""}</span>
          <div className="pager__btns">
            <button className="icon-btn icon-btn--bordered" id="txPrev" aria-label="Previous page" disabled={result ? result.page <= 1 : false} onClick={() => goPage(-1)}><Icon id="i-chevron-left" /></button>
            <span id="txPage" className="pager__page">{result ? `${result.page} / ${result.pages}` : ""}</span>
            <button className="icon-btn icon-btn--bordered" id="txNext" aria-label="Next page" disabled={result ? result.page >= result.pages : false} onClick={() => goPage(1)}><Icon id="i-chevron-right" /></button>
          </div>
        </div>
      </article>
    </section>
  );
}
