import { useCallback, useState } from "react";
import api from "../services/api.js";
import { dateTime, dtTime, money } from "../lib/format.js";
import { downloadCsv, toCsv, today } from "../lib/csv.js";
import { useDebouncedCallback, usePolling, useViewLoader } from "../hooks/index.js";
import { useAppData } from "../context/AppDataContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { useRoute } from "../context/RouteContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/ui/Icon.jsx";
import SearchInput from "../components/ui/SearchInput.jsx";
import SegmentedFilter from "../components/ui/SegmentedFilter.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";
import SummaryStats from "../components/ui/SummaryStats.jsx";
import { REFUND_REASON } from "../components/ui/RefundReasonSelect.jsx";
import InitiateRefundModal from "../components/modals/InitiateRefundModal.jsx";

const REFUND_STATUS = { pending: "Pending", processing: "Processing", succeeded: "Completed", failed: "Failed" };
const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "processing", label: "Processing" },
  { value: "succeeded", label: "Completed" },
  { value: "failed", label: "Failed" },
];
const statusTone = (status) => (status === "succeeded" ? "success" : status === "failed" ? "failed" : "pending");
const reasonLabel = (refund) => REFUND_REASON[refund.reason] || refund.reason;

function RefundDetails({ refund }) {
  return (
    <>
      <dl className="kv">
        <dt>Status</dt><dd><StatusBadge tone={statusTone(refund.status)}>{REFUND_STATUS[refund.status] || refund.status}</StatusBadge></dd>
        <dt>Transaction</dt><dd>{refund.transaction_public_id || refund.transaction_id}</dd>
        <dt>Customer</dt><dd>{refund.customer_name || "Guest"}</dd>
        <dt>Amount</dt><dd>{money(refund.amount_minor, true)}</dd>
        <dt>Reason</dt><dd>{reasonLabel(refund) || "—"}</dd>
        <dt>Requested</dt><dd>{dateTime(refund.requested_at)}</dd>
        <dt>Last updated</dt><dd>{dateTime(refund.updated_at || refund.requested_at)}</dd>
      </dl>
      {refund.failure_message && <p className="field__error">{refund.failure_message}</p>}
      <div className="form-actions"><button className="btn btn--ghost" data-close>Close</button></div>
    </>
  );
}

export default function RefundsView({ active }) {
  const { ready } = useAppData();
  const { tick } = useRoute();
  const { openModal } = useModal();
  const { toast } = useToast();
  const [all, setAll] = useState(null);
  const [status, setStatus] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [liveStatus, setLiveStatus] = useState("Refresh to check the latest refund statuses.");

  const load = useCallback(async (quiet = false) => {
    try {
      setAll(await api.listRefunds());
      setLiveStatus(`Refund statuses refreshed at ${dtTime.format(new Date())}. Updates depend on the provider/backend.`);
    } catch (err) {
      console.error(err);
      setLiveStatus("Couldn't refresh refund requests. Try again.");
      if (!quiet) toast(err.message || "Couldn't load refund requests.", "error");
    }
  }, [toast]);

  useViewLoader(active, () => load(), ready);
  usePolling(active, () => load(true), 15000, tick);

  const debouncedSearch = useDebouncedCallback(setSearch, 140);
  const onSearch = (value) => { setSearchText(value); debouncedSearch(value); };

  const list = all || [];
  const query = search.trim().toLowerCase();
  const refunds = list.filter((refund) => {
    const matchesStatus = status === "all" || refund.status === status;
    const matchesSearch = !query || [refund.id, refund.transaction_public_id, refund.customer_name, reasonLabel(refund)]
      .some((value) => String(value || "").toLowerCase().includes(query));
    return matchesStatus && matchesSearch;
  });
  const totalAmount = list.reduce((sum, refund) => sum + refund.amount_minor, 0);
  const inProgress = list.filter((refund) => ["pending", "processing"].includes(refund.status)).length;
  const hasRefunds = refunds.length > 0;

  const initiateRefund = async () => {
    try {
      const { data } = await api.listTransactions({ page: 1, page_size: 10000 });
      const refundable = data.filter((tx) => ["success", "partially_refunded"].includes(tx.status) && tx.amount_minor > (tx.refunded_minor || 0));
      if (!refundable.length) {
        toast("There are no transactions with a refundable balance.", "error");
        return;
      }
      openModal("Initiate a refund", <InitiateRefundModal refundable={refundable} onDone={() => load()} />);
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't load refundable transactions.", "error");
    }
  };

  const viewRefund = (refund) => openModal(`Refund ${refund.id}`, <RefundDetails refund={refund} />);

  const exportReport = () => {
    const head = ["refund_id", "transaction_id", "customer", "amount_bdt", "reason", "status", "requested_at", "updated_at"];
    const rows = refunds.map((refund) => [
      refund.id, refund.transaction_public_id || refund.transaction_id, refund.customer_name || "",
      (refund.amount_minor / 100).toFixed(2), reasonLabel(refund) || "",
      REFUND_STATUS[refund.status] || refund.status, refund.requested_at, refund.updated_at || "",
    ]);
    downloadCsv(toCsv([head, ...rows]), `refunds-${today()}.csv`);
    toast(`Exported ${refunds.length} refund requests`);
  };

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="refunds" aria-label="Refund management">
      <SummaryStats id="refundSummary" stats={all ? [
        { label: "Total requests", value: list.length, hint: "refunds submitted" },
        { label: "In progress", value: inProgress, hint: "pending or processing" },
        { label: "Refunded amount", value: money(totalAmount), hint: "all refund requests" },
      ] : []} />
      <article className="card section-card">
        <div className="card__head">
          <div><h2 className="card__title">Refund requests &amp; history</h2><p className="muted section-hint">Initiate refunds, review refund reasons, and track their latest status.</p></div>
          <div className="refund-actions">
            <button className="btn btn--ghost btn--sm" id="refundRefresh" type="button" onClick={() => load()}><Icon id="i-swap" />Refresh</button>
            <button className="btn btn--ghost btn--sm" id="refundExport" type="button" onClick={exportReport}><Icon id="i-download" />Download report</button>
            <button className="btn btn--primary btn--sm" id="refundCreate" type="button" onClick={initiateRefund}><Icon id="i-plus" />Initiate refund</button>
          </div>
        </div>
        <div className="toolbar refund-toolbar">
          <SearchInput id="refundSearch" placeholder="Search refund or transaction ID" ariaLabel="Search refunds by refund or transaction ID" value={searchText} onChange={onSearch} />
          <SegmentedFilter id="refundFilter" ariaLabel="Filter refunds by status" options={STATUS_OPTIONS} value={status} onChange={setStatus} />
        </div>
        <p className="tx-live-row muted" id="refundLiveStatus" role="status">{liveStatus}</p>
        <div className="table-wrap">
          <table className="table" id="refundsTable" hidden={all ? !hasRefunds : false}>
            <thead><tr><th>Refund ID</th><th>Transaction</th><th>Amount</th><th>Reason</th><th>Status</th><th>Requested</th></tr></thead>
            <tbody>
              {refunds.map((refund) => (
                <tr key={refund.id} data-refund-view={refund.id} tabIndex={0} aria-label={`View refund ${refund.id} details`}
                  onClick={() => viewRefund(refund)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); viewRefund(refund); } }}>
                  <td className="td-id">{refund.id}</td><td>{refund.transaction_public_id || refund.transaction_id}</td>
                  <td className="td-amount">{money(refund.amount_minor, true)}</td><td>{reasonLabel(refund) || "—"}</td>
                  <td><StatusBadge tone={statusTone(refund.status)}>{REFUND_STATUS[refund.status] || refund.status}</StatusBadge></td>
                  <td className="td-date">{dateTime(refund.requested_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table__empty" id="refundsEmpty" hidden={all ? hasRefunds : true}>
          {!all ? "No refund requests yet." : list.length ? "No refund requests match your search or status filter." : "No refund requests yet. Initiate a refund to start tracking it here."}
        </p>
      </article>
    </section>
  );
}
