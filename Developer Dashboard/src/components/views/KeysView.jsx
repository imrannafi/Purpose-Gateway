import { useEffect, useState } from "react";
import ActionButton from "../common/ActionButton";
import CopyButton from "../common/CopyButton";
import { KeyBadge } from "../common/Tags";
import { ViewLoading, ViewSection } from "./shared";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { useAsyncData } from "../../hooks/useAsyncData";
import { fmtDate, timeAgo } from "../../lib/format";

const maskedKey = (k) => k.key_prefix + "••••••••••••" + k.last_four;

function KeyItem({ apiKey, onRoll }) {
  const [shown, setShown] = useState(false);
  const id = apiKey.id;
  const isSecret = apiKey.key_type === "secret";

  return (
    <div className="v-item">
      <div className="v-item__top"><span className="v-item__title">{apiKey.name}</span><KeyBadge apiKey={apiKey} /></div>
      <div className="v-mono" data-secret-for={id}>{shown && apiKey.token ? apiKey.token : maskedKey(apiKey)}</div>
      <div className="v-item__meta">
        {isSecret ? "Secret key" : "Publishable key"} · Created {fmtDate(apiKey.created_at)} · {apiKey.last_used_at ? "Last used " + timeAgo(apiKey.last_used_at) : "Never used"}
        {isSecret && !apiKey.token && " · Shown only once when generated. Roll the keys if you've lost it."}
        {isSecret && apiKey.token && " · Copy it now. It won't be shown again after you leave this page."}
      </div>
      <div className="v-actions">
        {apiKey.token && <ActionButton icon="i-eye" label={shown ? "Hide" : "Reveal"} data-action="reveal-key" data-id={id} onClick={() => setShown(!shown)} />}
        {apiKey.token && <CopyButton className="btn btn--sm btn--ghost" icon="i-copy" label="Copy" data-action="copy-key" data-id={id} text={apiKey.token} message={apiKey.name + " copied to clipboard"} />}
        <ActionButton icon="i-refresh" label="Roll keys" className="btn--danger" confirm="Click again to replace both keys" busyLabel="Rolling…" data-action="roll-key" data-id={id} onClick={() => onRoll(apiKey)} />
      </div>
    </div>
  );
}

export default function KeysView() {
  const { setKeys, completeStep, user } = usePortal();
  const toast = useToast();
  const { data: keys, error, reload } = useAsyncData(() => api.getApiKeys());

  // Keep the dashboard card in sync with what this view shows.
  useEffect(() => {
    if (!keys) return;
    setKeys(keys);
    if (keys.length) completeStep("get_keys");
  }, [keys, setKeys, completeStep]);

  if (!keys) return <ViewLoading error={error} />;

  const canManage = !user || ["owner", "admin", "developer"].includes(user.role);
  const generate = (environment) => api.createApiKeys(environment).then((list) => {
    setKeys(list);
    toast((environment === "test" ? "Test" : "Live") + " keys generated. Copy the secret key now");
    return Promise.all([reload(), completeStep("get_keys")]);
  }).catch((err) => toast(err.message || "Couldn't generate keys", "error"));

  const hasEnv = (environment) => keys.some((k) => k.environment === environment);

  return (
    <ViewSection description="Your server authenticates with the secret key (sk_…). Test keys never move real money. Rolling replaces the key pair for that environment and revokes the old keys immediately, so update your integration right after.">
      {!canManage ? (
        <div className="v-empty">Only owners, admins and developers of {user && user.organization ? user.organization.name : "your merchant"} can view and manage API keys.</div>
      ) : (
        <>
          <div className="v-list">
            {/* keyed by last_four so a rolled key starts hidden again */}
            {keys.map((k) => <KeyItem key={k.id + k.last_four} apiKey={k} onRoll={(key) => generate(key.environment)} />)}
          </div>
          {(!hasEnv("test") || !hasEnv("live")) && (
            <div className="v-actions" style={{ marginTop: "14px" }}>
              {!hasEnv("test") && <ActionButton variant="btn btn--blue btn--sm" icon="i-key" label="Generate test keys" busyLabel="Generating…" data-action="create-keys" onClick={() => generate("test")} />}
              {!hasEnv("live") && <ActionButton icon="i-key" label="Generate live keys" busyLabel="Generating…" data-action="create-live-keys" onClick={() => generate("live")} />}
            </div>
          )}
          {!keys.length && <div className="v-empty">No active keys yet. Generate test keys to start integrating. Live keys are available once Purpose Gateway activates live mode for your business.</div>}
        </>
      )}
    </ViewSection>
  );
}
