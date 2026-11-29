import { useState } from "react";
import ActionButton from "../common/ActionButton";
import CopyButton from "../common/CopyButton";
import { ViewLoading, ViewSection, submitWith } from "./shared";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { useAsyncData } from "../../hooks/useAsyncData";
import { fmtDate, timeAgo } from "../../lib/format";

const maskSecret = (s) => "whsec_••••••••••••" + s.slice(-4);

function AddEndpointForm({ eventTypes, env, onAdded }) {
  const toast = useToast();
  const [adding, setAdding] = useState(false);

  const onSubmit = submitWith(setAdding, (form) => {
    const events = Array.from(form.querySelectorAll('input[name="events"]:checked')).map((c) => c.value);
    return api.createWebhook({
      url: form.elements.url.value,
      description: form.elements.description.value,
      enabled_events: events,
      environment: env
    }).then(() => {
      form.reset();
      toast("Endpoint added — reveal the signing secret to verify events");
      return onAdded();
    }).catch((err) => { toast(err.message, "error"); form.elements.url.focus(); });
  });

  return (
    <ViewSection
      title="Add an endpoint"
      description={<>Events from your <strong>{env === "test" ? "Sandbox" : "Live"}</strong> environment will be POSTed to this URL. Toggle Sandbox Mode to switch environments.</>}
    >
      <form className="v-form" data-form="webhook" noValidate onSubmit={onSubmit}>
        <div className="v-row">
          <label className="v-field">Endpoint URL<input name="url" type="url" inputMode="url" placeholder="https://example.com/webhooks" required /></label>
          <label className="v-field">Description<input name="description" maxLength={255} placeholder="Optional" /></label>
        </div>
        <div className="v-field">Events to send
          <div className="v-checks">
            {eventTypes.map((t) => (
              <label key={t}><input type="checkbox" name="events" value={t} defaultChecked={t.indexOf("payment.") === 0} />{t}</label>
            ))}
          </div>
        </div>
        <div className="v-form__foot"><button type="submit" className="btn btn--blue btn--sm" disabled={adding}>{adding ? "Adding…" : "Add endpoint"}</button></div>
      </form>
    </ViewSection>
  );
}

function EndpointItem({ endpoint: w, onChanged }) {
  const toast = useToast();
  const [shown, setShown] = useState(false);
  const id = w.id;

  const sendTest = () => api.sendTestWebhook(id).then((r) => {
    if (r.delivery.status === "delivered") toast("Test " + r.delivery.event_type + " delivered in " + r.delivery.duration_ms + " ms");
    else toast("Couldn't reach " + r.endpoint.url, "error");
    return onChanged();
  }).catch((err) => toast(err.message || "Test delivery failed", "error"));

  const rotate = () => api.rotateWebhookSecret(id).then(() => {
    toast("Signing secret rotated — update your server");
    return onChanged();
  }).catch((err) => toast(err.message || "Couldn't rotate the secret", "error"));

  const remove = () => api.deleteWebhook(id).then(() => {
    toast("Endpoint deleted");
    return onChanged();
  }).catch((err) => toast(err.message || "Couldn't delete the endpoint", "error"));

  return (
    <div className="v-item">
      <div className="v-item__top">
        <span className="v-item__title">{w.url}</span>
        {w.environment === "live" ? <span className="badge badge--muted">Live</span> : <span className="badge badge--test">Test</span>}
        {w.consecutive_failures > 0
          ? <span className="badge badge--warn">Failing ({w.consecutive_failures})</span>
          : <span className="badge badge--active"><span className="dot dot--green"></span>Enabled</span>}
      </div>
      <div className="v-item__meta">{w.description ? w.description + " · " : ""}Added {fmtDate(w.created_at)}</div>
      <div className="v-tags">{w.enabled_events.map((e) => <span key={e} className="v-tag">{e}</span>)}</div>
      <div className="v-mono" data-secret-for={id}>{shown ? w.signing_secret : maskSecret(w.signing_secret)}</div>
      <div className="v-actions">
        <ActionButton icon="i-send" label="Send test event" busyLabel="Sending…" data-action="send-webhook" data-id={id} onClick={sendTest} />
        <ActionButton icon="i-eye" label={shown ? "Hide" : "Reveal secret"} data-action="reveal-secret" data-id={id} onClick={() => setShown(!shown)} />
        <CopyButton className="btn btn--sm btn--ghost" icon="i-copy" label="Copy secret" data-action="copy-secret" data-id={id} text={w.signing_secret} message="Signing secret copied" />
        <ActionButton icon="i-refresh" label="Rotate secret" confirm="Click again to rotate" busyLabel="Rotating…" data-action="rotate-secret" data-id={id} onClick={rotate} />
        <ActionButton icon="i-trash" label="Delete" className="btn--danger" confirm="Click again to delete" busyLabel="Deleting…" data-action="delete-webhook" data-id={id} onClick={remove} />
      </div>
      {(w.deliveries || []).length > 0 && (
        <div className="v-deliveries">
          {w.deliveries.map((d) => (
            <div className="v-delivery" key={d.id}>
              <span className={"dot " + (d.status === "delivered" ? "dot--green" : "dot--red")}></span>
              <span>{d.event_type}</span>
              <span>{(d.status === "delivered" ? "Delivered" : "Failed") + (d.response_status ? " · " + d.response_status : "") + " · " + d.duration_ms + " ms"}</span>
              <time dateTime={d.created_at}>{timeAgo(d.created_at)}</time>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function WebhooksView() {
  const { sandbox, openView } = usePortal();
  const { data, error, reload } = useAsyncData(() => api.getWebhooks());
  if (!data) return <ViewLoading error={error} />;

  const { endpoints, event_types: eventTypes } = data;
  return (
    <>
      <AddEndpointForm eventTypes={eventTypes} env={sandbox ? "test" : "live"} onAdded={reload} />
      <ViewSection
        title="Endpoints"
        description={<>{endpoints.length} registered · signatures explained in <button type="button" className="link-btn" data-action="open-view" data-view="docs" data-arg="webhook-signatures" onClick={() => openView("docs", "webhook-signatures")}>Webhook signatures</button></>}
      >
        {endpoints.length ? (
          <div className="v-list">
            {/* keyed by secret so a rotated secret starts hidden again */}
            {endpoints.map((w) => <EndpointItem key={w.id + w.signing_secret.slice(-4)} endpoint={w} onChanged={reload} />)}
          </div>
        ) : <div className="v-empty">No endpoints yet. Add one above to start receiving events.</div>}
      </ViewSection>
    </>
  );
}
