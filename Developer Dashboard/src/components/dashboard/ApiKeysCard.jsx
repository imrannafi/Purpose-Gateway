import { useState } from "react";
import Icon from "../common/Icon";
import CardHead from "../common/CardHead";
import HashLink from "../common/HashLink";
import { KeyBadge, Skeleton } from "../common/Tags";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { copyText } from "../../lib/clipboard";

function KeyIcon() {
  return (
    <svg className="key__icon" viewBox="0 0 24 28" aria-hidden="true">
      <path fill="#3b5bfd" d="M5 1h10l7 7v16a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z" />
      <path fill="#93a8ff" d="M15 1v5a2 2 0 0 0 2 2h5z" />
      <path d="M7 15h10M7 20h7" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

function KeyRow({ apiKey }) {
  const toast = useToast();
  const [done, setDone] = useState(false);

  const copy = () => {
    if (!apiKey.token) { toast("Secret keys are shown once. Roll the keys on the API Keys page to get a new one", "error"); return; }
    copyText(apiKey.token).then(() => {
      setDone(true);
      toast(apiKey.name + " copied to clipboard");
      setTimeout(() => setDone(false), 1600);
    }, () => toast("Couldn't access the clipboard", "error"));
  };

  return (
    <div className="key" data-key-id={apiKey.id}>
      <KeyIcon />
      <div className="key__body">
        <div className="key__top"><span className="key__name">{apiKey.name}</span><KeyBadge apiKey={apiKey} /></div>
        <div className="key__value" title={"Ends in " + apiKey.last_four}>{apiKey.key_prefix}••••••••••••••••</div>
      </div>
      <div className="key__actions">
        <button className={"key__btn" + (done ? " is-done" : "")} data-copy-key={apiKey.id} aria-label={"Copy " + apiKey.name} onClick={copy}>
          <Icon id={done ? "i-check" : "i-copy"} className="icon--sm" />
        </button>
      </div>
    </div>
  );
}

export default function ApiKeysCard() {
  const { keys } = usePortal();
  return (
    <article className="card" id="keys" aria-labelledby="keysTitle">
      <CardHead
        icon="i-key"
        titleId="keysTitle"
        title="Your API Keys"
        action={<HashLink href="#keys" view="keys" className="chip chip--soft">View All <Icon id="i-arrow-right" className="icon--xs" /></HashLink>}
        subtitle="Manage your API keys and credentials"
      />
      <div className="key-list" id="keyList">
        {!keys ? <><Skeleton /><Skeleton /></> : keys.length ? keys.map((k) => <KeyRow key={k.id} apiKey={k} />) : (
          <p className="v-muted" style={{ padding: "8px 4px" }}>No active API keys yet. Open <HashLink href="#keys" view="keys" className="link-btn">API Keys</HashLink> to generate your test keys.</p>
        )}
      </div>
    </article>
  );
}
