import { useState } from "react";
import ActionButton from "../common/ActionButton";
import Select from "../common/Select";
import { ViewLoading, ViewSection, submitWith } from "./shared";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { useAsyncData } from "../../hooks/useAsyncData";
import { fmtDate, timeAgo } from "../../lib/format";

const TICKET_CATEGORIES = [["integration", "Integration"], ["payments", "Payments"], ["webhooks", "Webhooks"], ["account", "Account & keys"], ["billing", "Billing"]];
const TICKET_PRIORITIES = [["low", "Low"], ["normal", "Normal"], ["high", "High"], ["urgent", "Urgent — production down"]];
const GUIDES = [["errors", "Error codes"], ["webhook-signatures", "Webhook signatures"], ["rate-limits", "Rate limits"], ["auth", "Authentication"]];

function NewTicketForm({ onCreated }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const onSubmit = submitWith(setBusy, (form) => {
    const f = form.elements;
    return api.createSupportTicket({
      subject: f.subject.value, category: f.category.value, priority: f.priority.value,
      related_request_id: f.request_id.value, message: f.message.value
    }).then((t) => {
      form.reset();
      toast("Ticket " + t.public_id + " created");
      return onCreated(t);
    }).catch((err) => toast(err.message, "error"));
  });

  return (
    <ViewSection title="Contact support" description="Our developer-support team replies within 4 business hours.">
      <form className="v-form" data-form="ticket" noValidate onSubmit={onSubmit}>
        <label className="v-field">Subject<input name="subject" maxLength={200} placeholder="e.g. bKash payments stuck in pending" required /></label>
        <div className="v-row">
          <label className="v-field">Category<Select name="category" defaultValue="integration" options={TICKET_CATEGORIES} /></label>
          <label className="v-field">Priority<Select name="priority" defaultValue="normal" options={TICKET_PRIORITIES} /></label>
        </div>
        <label className="v-field"><span>Request ID <span className="v-muted">(optional, from the error response)</span></span><input name="request_id" maxLength={40} placeholder="req_…" /></label>
        <label className="v-field">Message<textarea name="message" placeholder="What happened, what you expected, and steps to reproduce." required></textarea></label>
        <div className="v-form__foot"><button type="submit" className="btn btn--blue btn--sm" disabled={busy}>{busy ? "Submitting…" : "Submit ticket"}</button></div>
      </form>
    </ViewSection>
  );
}

function Ticket({ ticket: t, open, onToggle, onChanged }) {
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const cat = (TICKET_CATEGORIES.find((c) => c[0] === t.category) || [0, t.category])[1];

  const onReply = submitWith(setSending, (form) => api.replySupportTicket(t.id, form.elements.body.value).then(() => {
    form.reset();
    toast("Reply sent");
    return onChanged();
  }).catch((err) => toast(err.message, "error")));

  const resolve = () => api.closeSupportTicket(t.id).then((res) => {
    toast(res.public_id + " marked as resolved");
    return onChanged();
  }).catch((err) => toast(err.message, "error"));

  return (
    <div className="v-item">
      <div className="v-item__top">
        <span className="v-item__title">{t.subject}</span>
        {t.status === "closed" ? <span className="badge badge--muted">Closed</span> : <span className="badge badge--test">Open</span>}
      </div>
      <div className="v-item__meta">
        {t.public_id} · {cat} · {t.priority} priority · {fmtDate(t.created_at)}{t.related_request_id ? " · " + t.related_request_id : ""}
      </div>
      <div className="v-actions">
        <ActionButton icon="i-chevron-down" label={(open ? "Hide" : "View") + " conversation (" + t.messages.length + ")"} data-action="ticket-toggle" data-id={t.id} onClick={onToggle} />
      </div>
      {open && (
        <>
          <div className="v-thread">
            {t.messages.map((m, i) => (
              <div key={i} className={"v-msg" + (m.is_staff ? " v-msg--staff" : "")}>
                <div className="v-msg__head">{m.author} · {timeAgo(m.created_at)}</div>
                <p>{m.body}</p>
              </div>
            ))}
          </div>
          {t.status !== "closed" && (
            <form className="v-form" data-form="reply" data-id={t.id} style={{ marginTop: "12px" }} noValidate onSubmit={onReply}>
              <label className="v-field">Reply<textarea name="body" placeholder="Add more details…"></textarea></label>
              <div className="v-form__foot">
                <ActionButton icon="i-check" label="Mark as resolved" busyLabel="Resolving…" data-action="close-ticket" data-id={t.id} onClick={resolve} />
                <button type="submit" className="btn btn--blue btn--sm" disabled={sending}>{sending ? "Sending…" : "Send reply"}</button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}

export default function SupportView() {
  const { openView } = usePortal();
  const { data: tickets, error, reload } = useAsyncData(() => api.getSupportTickets());
  const [openTicket, setOpenTicket] = useState(null);
  if (!tickets) return <ViewLoading error={error} />;

  return (
    <>
      <ViewSection title="Quick answers" description="Most questions are covered in the docs.">
        <div className="v-actions">
          {GUIDES.map(([slug, label]) => (
            <ActionButton key={slug} icon="i-book" label={label} data-action="open-view" data-view="docs" data-arg={slug} onClick={() => openView("docs", slug)} />
          ))}
        </div>
      </ViewSection>
      <NewTicketForm onCreated={(t) => { setOpenTicket(t.id); return reload(); }} />
      <ViewSection title="Your tickets" description={tickets.length + " total"}>
        {tickets.length ? (
          <div className="v-list">
            {tickets.map((t) => (
              <Ticket key={t.id} ticket={t} open={openTicket === t.id} onToggle={() => setOpenTicket(openTicket === t.id ? null : t.id)} onChanged={reload} />
            ))}
          </div>
        ) : <div className="v-empty">You haven&apos;t opened any tickets.</div>}
      </ViewSection>
    </>
  );
}
