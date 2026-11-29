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

function KeyItem({ apiKey, onRolled }) {
  const toast = useToast();
  const [shown, setShown] = useState(false);
  const id = apiKey.id;

  const roll = () => api.rollApiKey(id).then(onRolled).catch((err) => toast(err.message || "Couldn't roll the key", "error"));

  return (
    <div className="v-item">
      <div className="v-item__top"><span className="v-item__title">{apiKey.name}</span><KeyBadge apiKey={apiKey} /></div>
      <div className="v-mono" data-secret-for={id}>{shown ? apiKey.mock_token : maskedKey(apiKey)}</div>
      <div className="v-item__meta">Created {fmtDate(apiKey.created_at)} · {apiKey.last_used_at ? "Last used " + timeAgo(apiKey.last_used_at) : "Never used"}</div>
      <div className="v-actions">
        <ActionButton icon="i-eye" label={shown ? "Hide" : "Reveal"} data-action="reveal-key" data-id={id} onClick={() => setShown(!shown)} />
        <CopyButton className="btn btn--sm btn--ghost" icon="i-copy" label="Copy" data-action="copy-key" data-id={id} text={apiKey.mock_token} message={apiKey.name + " copied to clipboard"} />
        <ActionButton icon="i-refresh" label="Roll key" className="btn--danger" confirm="Click again to roll" busyLabel="Rolling…" data-action="roll-key" data-id={id} onClick={roll} />
      </div>
    </div>
  );
}

export default function KeysView() {
  const { setKeys, completeStep } = usePortal();
  const toast = useToast();
  const { data: keys, error, reload } = useAsyncData(() => api.getApiKeys());

  // Keep the dashboard card in sync with what this view shows.
  useEffect(() => {
    if (!keys) return;
    setKeys(keys);
    completeStep("get_keys");
  }, [keys, setKeys, completeStep]);

  if (!keys) return <ViewLoading error={error} />;

  const onRolled = (k) => {
    setKeys((list) => (list || []).map((x) => (x.id === k.id ? k : x)));
    toast(k.name + " rolled — the old key no longer works");
    return Promise.all([reload(), completeStep("get_keys")]);
  };

  return (
    <ViewSection description="Keys authenticate your requests. Test keys never move real money. Rolling a key revokes the old one immediately, so update your integration right after.">
      <div className="v-list">
        {/* keyed by last_four so a rolled key starts hidden again */}
        {keys.map((k) => <KeyItem key={k.id + k.last_four} apiKey={k} onRolled={onRolled} />)}
      </div>
    </ViewSection>
  );
}
