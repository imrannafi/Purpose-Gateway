import { useState } from "react";
import ActionButton from "../common/ActionButton";
import CopyButton from "../common/CopyButton";
import { ViewLoading, ViewSection, submitWith } from "./shared";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { useAsyncData } from "../../hooks/useAsyncData";
import { fmtDate, timeAgo } from "../../lib/format";

const ENV_LABEL = { test: "Sandbox", live: "Live" };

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
      toast("Endpoint added. Use the signing secret below to verify events");
      return onAdded();
    }).catch((err) => { toast(err.message, "error"); form.elements.url.focus(); });
  });

  return (
    <ViewSection
      title="Add an endpoint"
      description={<>Events from your <strong>{ENV_LABEL[env]}</strong> environment will be POSTed to this URL. Toggle Sandbox Mode to switch environments.</>}
    >
      <form className="v-form" data-form="webhook" noValidate onSubmit={onSubmit}>
        <div className="v-row">
          <label className="v-field">Endpoint URL<input name="url" type="url" inputMode="url" placeholder="https://example.com/webhooks" required /></label>
          <label className="v-field">Description<input name="description" maxLength={200} placeholder="Optional" /></label>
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

/* One signing secret per environment signs every delivery (PG-Signature). */
function SigningSecret({ env, status, onChanged }) {
  const toast = useToast();
  const [secret, setSecret] = useState(null);

  const reveal = () => {
    if (secret) { setSecret(null); return null; }
    return api.revealWebhookSecret(env).then(setSecret).catch((err) => toast(err.message || "Couldn't reveal the secret", "error"));
  };
  const rotate = () => api.rotateWebhookSecret(env).then((s) => {
    setSecret(s);
    toast(ENV_LABEL[env] + " signing secret rotated. Update your server");
    return onChanged();
  }).catch((err) => toast(err.message || "Couldn't rotate the secret", "error"));

  const masked = status && status.exists ? "whsec_••••••••••••" + (status.last_four || "") : null;
  return (
    <div className="v-item">
      <div className="v-item__top">
        <span className="v-item__title">{ENV_LABEL[env]} signing secret</span>
        {env === "live" ? <span className="badge badge--muted">Live</span> : <span className="badge badge--test">Test</span>}
      </div>
      <div className={"v-mono" + (secret || masked ? "" : " v-mono--empty")}>{secret || masked || "Created automatically with your first endpoint (or when revealed)."}</div>
      <div className="v-item__meta">
        {status && status.exists
          ? "Created " + fmtDate(status.created_at) + (status.rotated_at ? " · Rotated " + timeAgo(status.rotated_at) : "")
          : status && status.error ? status.error : "Not created yet"}
      </div>
      <div className="v-actions">
        <ActionButton icon="i-eye" label={secret ? "Hide" : "Reveal secret"} busyLabel="Loading…" data-action="reveal-secret" data-env={env} onClick={reveal} />
        {secret && <CopyButton className="btn btn--sm btn--ghost" icon="i-copy" label="Copy secret" data-action="copy-secret" text={secret} message="Signing secret copied" />}
        <ActionButton icon="i-refresh" label="Rotate secret" confirm="Click again to rotate" busyLabel="Rotating…" data-action="rotate-secret" data-env={env} onClick={rotate} />
      </div>
    </div>
  );
}

function deliveryText(d) {
  const label = d.status === "delivered" ? "Delivered" : d.status === "pending" ? "Pending" : "Failed";
  return label + (d.response_status ? " · " + d.response_status : "") + (d.duration_ms != null ? " · " + d.duration_ms + " ms" : "");
}

function EndpointItem({ endpoint: w, onChanged }) {
  const toast = useToast();
  const [lastTest, setLastTest] = useState(null);
  const id = w.id;
  const enabled = w.status === "enabled";

  const sendTest = () => api.sendTestWebhook(w).then((r) => {
    setLastTest(r.delivery);
    if (r.delivery.status === "delivered") toast("Test event delivered in " + r.delivery.duration_ms + " ms (HTTP " + r.delivery.response_status + ")");
    else toast("Couldn't deliver to " + w.url + (r.delivery.response_status ? " (HTTP " + r.delivery.response_status + ")" : r.delivery.error ? ": " + r.delivery.error : ""), "error");
  }).catch((err) => toast(err.message || "Test delivery failed", "error"));

  const toggle = () => api.setWebhookStatus(id, enabled ? "disabled" : "enabled").then(() => {
    toast(enabled ? "Endpoint disabled. No more events will be sent to it" : "Endpoint enabled");
    return onChanged();
  }).catch((err) => toast(err.message || "Couldn't update the endpoint", "error"));

  const deliveries = (lastTest ? [{ ...lastTest, created_at: new Date().toISOString() }] : []).concat(w.deliveries || []).slice(0, 5);

  return (
    <div className="v-item">
      <div className="v-item__top">
        <span className="v-item__title">{w.url}</span>
        {w.environment === "live" ? <span className="badge badge--muted">Live</span> : <span className="badge badge--test">Test</span>}
        {!enabled
          ? <span className="badge badge--muted">Disabled</span>
          : w.consecutive_failures > 0
            ? <span className="badge badge--warn">Failing ({w.consecutive_failures})</span>
            : <span className="badge badge--active"><span className="dot dot--green"></span>Enabled</span>}
      </div>
      <div className="v-item__meta">{w.description ? w.description + " · " : ""}Added {fmtDate(w.created_at)}{w.disabled_reason ? " · " + w.disabled_reason : ""}</div>
      <div className="v-tags">{w.enabled_events.map((e) => <span key={e} className="v-tag">{e}</span>)}</div>
      <div className="v-actions">
        <ActionButton icon="i-send" label="Send test event" busyLabel="Sending…" data-action="send-webhook" data-id={id} onClick={sendTest} />
        <ActionButton
          icon={enabled ? "i-x" : "i-check"}
          label={enabled ? "Disable" : "Enable"}
          className={enabled ? "btn--danger" : ""}
          confirm={enabled ? "Click again to disable" : undefined}
          busyLabel={enabled ? "Disabling…" : "Enabling…"}
          data-action="toggle-webhook"
          data-id={id}
          onClick={toggle}
        />
      </div>
      {deliveries.length > 0 && (
        <div className="v-deliveries">
          {deliveries.map((d) => (
            <div className="v-delivery" key={d.id}>
              <span className={"dot " + (d.status === "delivered" ? "dot--green" : d.status === "pending" ? "dot--pink" : "dot--red")}></span>
              <span>{d.event_type}</span>
              <span>{deliveryText(d)}</span>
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

  const { endpoints, event_types: eventTypes, secrets } = data;
  const env = sandbox ? "test" : "live";
  return (
    <>
      <AddEndpointForm eventTypes={eventTypes} env={env} onAdded={reload} />
      <ViewSection
        title="Signing secret"
        description={<>Every delivery carries a <code>PG-Signature</code> header signed with this secret. See <button type="button" className="link-btn" data-action="open-view" data-view="docs" data-arg="webhook-signatures" onClick={() => openView("docs", "webhook-signatures")}>Webhook signatures</button>. Revealing and rotating are recorded in the audit log.</>}
      >
        <div className="v-list">
          <SigningSecret key={env} env={env} status={secrets[env]} onChanged={reload} />
        </div>
      </ViewSection>
      <ViewSection title="Endpoints" description={endpoints.length + " registered across Sandbox and Live"}>
        {endpoints.length ? (
          <div className="v-list">
            {endpoints.map((w) => <EndpointItem key={w.id} endpoint={w} onChanged={reload} />)}
          </div>
        ) : <div className="v-empty">No endpoints yet. Add one above to start receiving events.</div>}
      </ViewSection>
    </>
  );
}
