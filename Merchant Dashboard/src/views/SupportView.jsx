import { useCallback, useState } from "react";
import api from "../services/api.js";
import { dateTime } from "../lib/format.js";
import { useDebouncedCallback, useViewLoader } from "../hooks/index.js";
import { useAppData } from "../context/AppDataContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/ui/Icon.jsx";
import SearchInput from "../components/ui/SearchInput.jsx";
import SegmentedFilter from "../components/ui/SegmentedFilter.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";

const TICKET_STATUS = { open: "Open", pending_support: "With support", pending_merchant: "Waiting on you", resolved: "Resolved", closed: "Closed" };
const TICKET_CATEGORY = { payments: "Payments", payouts: "Payouts", integration: "Integrations & gateways", account: "Account settings", billing: "Billing", general: "Other" };
const STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "pending_support", label: "With support" },
  { value: "pending_merchant", label: "Waiting on you" },
  { value: "resolved", label: "Resolved" },
];
const EMPTY_FORM = { category: "payments", subject: "", transaction: "", message: "" };

const ticketTone = (status) => (status === "resolved" || status === "closed" ? "success" : status === "open" ? "pending" : "processing");

function TicketDetails({ ticket, fallbackAuthor }) {
  const messages = ticket.messages || [{ author_type: "merchant_user", author_name: fallbackAuthor, body: ticket.message, created_at: ticket.created_at }];
  return (
    <>
      <div className="ticket-detail-meta">
        <StatusBadge tone={ticketTone(ticket.status)}>{TICKET_STATUS[ticket.status] || ticket.status}</StatusBadge>
        <span className="muted">{TICKET_CATEGORY[ticket.category] || ticket.category} · {dateTime(ticket.created_at)}</span>
      </div>
      {ticket.related_transaction_public_id && <p className="ticket-reference">Related transaction: <strong>{ticket.related_transaction_public_id}</strong></p>}
      <div className="ticket-thread">
        {messages.map((message, i) => (
          <article key={i} className={"ticket-message " + (message.author_type === "merchant_user" ? "ticket-message--merchant" : "")}>
            <div className="ticket-message__head"><strong>{message.author_name || (message.author_type === "merchant_user" ? "You" : "Purpose Gateway Support")}</strong><time>{dateTime(message.created_at)}</time></div>
            <p>{message.body}</p>
          </article>
        ))}
      </div>
      <div className="ticket-note muted">You’ll receive an update when our team replies.</div>
    </>
  );
}

export default function SupportView({ active }) {
  const { ready, user } = useAppData();
  const { openModal } = useModal();
  const { toast } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [sending, setSending] = useState(false);
  const [all, setAll] = useState(null);
  const [status, setStatus] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    try {
      setAll(await api.listSupportTickets());
    } catch (err) {
      console.error(err);
      toast("Couldn't load support requests.", "error");
    }
  }, [toast]);

  useViewLoader(active, load, ready);

  const debouncedSearch = useDebouncedCallback(setSearch, 140);
  const onSearch = (value) => { setSearchText(value); debouncedSearch(value); };
  const field = (key) => ({ value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) });

  const list = all || [];
  const query = search.trim().toLowerCase();
  const tickets = list.filter((ticket) => {
    const matchesStatus = status === "all" || ticket.status === status;
    const matchesQuery = !query || [ticket.public_id, ticket.subject, ticket.category].some((value) => String(value || "").toLowerCase().includes(query));
    return matchesStatus && matchesQuery;
  });
  const hasTickets = tickets.length > 0;

  const showTicket = async (publicId) => {
    try {
      const ticket = await api.getSupportTicket(publicId);
      openModal(`${ticket.public_id} · ${ticket.subject}`, <TicketDetails ticket={ticket} fallbackAuthor={user && user.full_name} />);
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't load that support request.", "error");
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setSending(true);
    try {
      const ticket = await api.createSupportTicket({
        category: form.category,
        subject: form.subject,
        related_transaction_id: form.transaction.trim(),
        message: form.message,
      });
      setForm(EMPTY_FORM);
      await load();
      toast(`Message sent · ${ticket.public_id}`);
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't send your message.", "error");
    } finally { setSending(false); }
  };

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="support" aria-label="Support">
      <div className="support-grid">
        <article className="card">
          <div className="card__head"><div><h2 className="card__title">Contact support</h2><p className="muted section-hint">Send our team a message and track your request.</p></div></div>
          <form id="supportForm" onSubmit={onSubmit}>
            <div className="field"><label htmlFor="supportCategory">Topic</label>
              <select id="supportCategory" required {...field("category")}>
                {Object.entries(TICKET_CATEGORY).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="field"><label htmlFor="supportSubject">Subject</label><input id="supportSubject" required maxLength={160} placeholder="How can we help?" {...field("subject")} /></div>
            <div className="field"><label htmlFor="supportTransaction">Related transaction <span className="muted" style={{ fontWeight: 400 }}>(optional)</span></label><input id="supportTransaction" maxLength={24} placeholder="e.g. PGT-78452" {...field("transaction")} /><span className="field__hint">Add a transaction ID so we can investigate payment issues faster.</span></div>
            <div className="field"><label htmlFor="supportMessage">Message</label><textarea id="supportMessage" required maxLength={2000} placeholder="Share what happened and what you have already tried." {...field("message")}></textarea><span className="field__hint"><span id="supportCharCount">{form.message.length}</span>/2000</span></div>
            <div className="form-actions"><button className="btn btn--primary" type="submit" disabled={sending}>Send message <Icon id="i-send" /></button></div>
          </form>
        </article>
        <article className="card">
          <div className="card__head"><div><h2 className="card__title">Help center</h2><p className="muted section-hint">Quick answers to common questions.</p></div></div>
          <div className="faq-list">
            <details><summary>When will a payout arrive?</summary><p className="muted">Standard payouts are usually delivered within one business day after they are requested.</p></details>
            <details><summary>How do I share a payment link?</summary><p className="muted">Create a link, copy its URL, and send it to your customer through your preferred channel.</p></details>
            <details><summary>Can I refund a payment?</summary><p className="muted">Open a successful transaction and choose Refund. Refunds can be full or partial.</p></details>
          </div>
        </article>
      </div>
      <article className="card section-card">
        <div className="card__head"><div><h2 className="card__title">Your support requests</h2><p className="muted section-hint">Messages you have sent to our team.</p></div></div>
        <div className="toolbar support-toolbar">
          <SearchInput id="ticketSearch" placeholder="Search ticket ID or subject" ariaLabel="Search support requests" value={searchText} onChange={onSearch} />
          <SegmentedFilter id="ticketFilter" ariaLabel="Filter support requests" options={STATUS_OPTIONS} value={status} onChange={setStatus} />
        </div>
        <div className="table-wrap">
          <table className="table" id="ticketsTable" hidden={all ? !hasTickets : false}>
            <thead><tr><th>Ticket</th><th>Subject</th><th>Topic</th><th>Status</th><th>Created</th></tr></thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.public_id} data-ticket-view={ticket.public_id} tabIndex={0} aria-label={`View support request ${ticket.public_id}`}
                  onClick={() => showTicket(ticket.public_id)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); showTicket(ticket.public_id); } }}>
                  <td className="td-id">{ticket.public_id}</td><td>{ticket.subject}</td>
                  <td>{TICKET_CATEGORY[ticket.category] || ticket.category}</td>
                  <td><StatusBadge tone={ticketTone(ticket.status)}>{TICKET_STATUS[ticket.status] || ticket.status}</StatusBadge></td>
                  <td className="td-date">{dateTime(ticket.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table__empty" id="ticketsEmpty" hidden={all ? hasTickets : true}>{list.length ? "No support requests match your search or status filter." : "No support requests yet."}</p>
      </article>
    </section>
  );
}
