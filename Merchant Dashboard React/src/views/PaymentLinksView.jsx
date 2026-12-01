import { useCallback, useEffect, useRef, useState } from "react";
import api from "../services/api.js";
import { dateTime, money, nf0 } from "../lib/format.js";
import { useDebouncedCallback, useViewLoader } from "../hooks/index.js";
import { useAppData } from "../context/AppDataContext.jsx";
import { useActions } from "../context/ActionsContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/ui/Icon.jsx";
import SearchInput from "../components/ui/SearchInput.jsx";
import SegmentedFilter from "../components/ui/SegmentedFilter.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";

const amountText = (link) => (link.amount_minor == null ? "Customer chooses" : money(link.amount_minor, true));
const LinkStatus = ({ link }) => <StatusBadge tone={link.status === "active" ? "success" : "pending"}>{link.status === "active" ? "Active" : "Paused"}</StatusBadge>;

function PaymentLinkDetails({ link, onChanged }) {
  const { copyText, toast } = useToast();
  const { closeModal } = useModal();
  const [busy, setBusy] = useState(false);

  const toggleStatus = async () => {
    setBusy(true);
    try {
      const nextStatus = link.status === "active" ? "paused" : "active";
      await api.updatePaymentLinkStatus(link.id, nextStatus);
      await onChanged();
      toast(nextStatus === "paused" ? "Payment link paused" : "Payment link resumed");
      closeModal();
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't update payment link.", "error");
      setBusy(false);
    }
  };

  return (
    <>
      <p className="muted">{link.description || "No description added."}</p>
      <dl className="kv link-details">
        <dt>Status</dt><dd><LinkStatus link={link} /></dd>
        <dt>Amount</dt><dd>{amountText(link)}</dd>
        <dt>Payments</dt><dd>{nf0.format(link.uses_count || 0)}</dd>
        <dt>Created</dt><dd>{dateTime(link.created_at)}</dd>
      </dl>
      <div className="field"><label htmlFor="linkUrl">Shareable payment URL</label>
        <div className="copy-row"><input id="linkUrl" readOnly value={link.url} /><button className="btn btn--primary btn--sm" type="button" onClick={() => copyText(link.url, "Payment link copied")}><Icon id="i-copy" />Copy</button></div>
      </div>
      <div className="form-actions">
        <button className="btn btn--ghost" type="button" data-close>Close</button>
        <button className={"btn " + (link.status === "active" ? "btn--ghost" : "btn--primary")} type="button" disabled={busy} onClick={toggleStatus}>{link.status === "active" ? "Pause link" : "Resume link"}</button>
      </div>
    </>
  );
}

export default function PaymentLinksView({ active }) {
  const { ready, versions } = useAppData();
  const { openCreateLink } = useActions();
  const { openModal } = useModal();
  const { toast, copyText } = useToast();
  const [all, setAll] = useState(null);
  const [status, setStatus] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      setAll(await api.listPaymentLinks());
    } catch (err) {
      console.error(err);
      toast("Couldn't load payment links.", "error");
    }
  }, [toast]);

  useViewLoader(active, load, ready);

  // A link created from the dialog refreshes the list while this page is open.
  const seenVersion = useRef(versions.links);
  useEffect(() => {
    if (seenVersion.current === versions.links) return;
    seenVersion.current = versions.links;
    if (active) load();
  }, [versions.links, active, load]);

  const debouncedSearch = useDebouncedCallback(setSearch, 140);
  const onSearch = (value) => { setSearchText(value); debouncedSearch(value); };

  const list = all || [];
  const query = search.trim().toLowerCase();
  const filtered = list.filter((link) => {
    const matchesStatus = status === "all" || link.status === status;
    const matchesQuery = !query || [link.title, link.slug, link.description, link.url].some((value) => String(value || "").toLowerCase().includes(query));
    return matchesStatus && matchesQuery;
  });
  const hasLinks = filtered.length > 0;

  const openDetails = (id) => {
    const link = list.find((item) => item.id === id);
    if (!link) return toast("Payment link not found. Refresh and try again.", "error");
    openModal(link.title, <PaymentLinkDetails link={link} onChanged={load} />);
  };

  const filterOptions = [
    { value: "all", label: <>All <span id="linkAllCount">{list.length}</span></> },
    { value: "active", label: <>Active <span id="linkActiveCount">{list.filter((link) => link.status === "active").length}</span></> },
    { value: "paused", label: <>Paused <span id="linkPausedCount">{list.filter((link) => link.status === "paused").length}</span></> },
  ];

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="payment-links" aria-label="Payment links">
      <article className="card">
        <div className="card__head">
          <div><h2 className="card__title">Your payment links</h2><p className="muted section-hint">Create, share and manage reusable checkout links.</p></div>
          <button className="btn btn--primary btn--sm" onClick={openCreateLink}><Icon id="i-plus" />Add Payment Link</button>
        </div>
        <div className="toolbar links-toolbar">
          <SearchInput id="linkSearch" placeholder="Search payment links" ariaLabel="Search payment links" value={searchText} onChange={onSearch} />
          <SegmentedFilter id="linkFilter" ariaLabel="Filter payment links" options={filterOptions} value={status} onChange={setStatus} />
        </div>
        <div className="table-wrap">
          <table className="table" id="linksTable" hidden={all ? !hasLinks : false}>
            <thead><tr><th>Title</th><th>Amount</th><th>Status</th><th>Payment activity</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {filtered.map((link) => (
                <tr key={link.id}>
                  <td data-col="title"><strong>{link.title}</strong><small className="table-sub">{link.slug}</small></td>
                  <td data-col="amount">{amountText(link)}</td>
                  <td data-col="status"><LinkStatus link={link} /></td>
                  <td data-col="uses">{nf0.format(link.uses_count || 0)} {link.uses_count === 1 ? "payment" : "payments"}<small className="table-sub">{dateTime(link.created_at)}</small></td>
                  <td data-col="actions"><div className="table-actions">
                    <button className="icon-btn icon-btn--bordered" aria-label={`Copy ${link.title} link`} onClick={() => copyText(link.url, "Payment link copied")}><Icon id="i-copy" /></button>
                    <button className="btn btn--ghost btn--sm" onClick={() => openDetails(link.id)}>Manage</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="links-empty" id="linksEmpty" hidden={all ? hasLinks : true}>
          <span className="empty__icon"><Icon id="i-link" /></span>
          <strong id="linksEmptyTitle">{list.length ? "No matching payment links" : "No payment links yet"}</strong>
          <p className="muted" id="linksEmptyText">{list.length ? "Try a different search or status filter, or add a new payment link." : "Create a link to start collecting payments without a website."}</p>
          <button className="btn btn--primary btn--sm" onClick={openCreateLink}><Icon id="i-plus" />Add Payment Link</button>
        </div>
      </article>
    </section>
  );
}
