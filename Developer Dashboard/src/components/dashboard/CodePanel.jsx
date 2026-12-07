import { useRef, useState } from "react";
import Icon from "../common/Icon";
import CopyButton from "../common/CopyButton";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { tokenizeLine } from "../../lib/highlight";

const TABS = [["curl", "cURL"], ["node", "Node.js"], ["python", "Python"], ["php", "PHP"]];

function PlayGlyph() {
  return <svg viewBox="0 0 24 24"><polygon points="9 7 17 12 9 17" /></svg>;
}

function CodeLines({ src, lang }) {
  return src.split("\n").map((line, i) => {
    const tokens = tokenizeLine(line, lang);
    return (
      <span className="line" key={i}>
        {tokens.length ? tokens.map((t, j) => (t.cls ? <span key={j} className={t.cls}>{t.text}</span> : t.text)) : " "}
      </span>
    );
  });
}

export default function CodePanel() {
  const { samples, lang, setLang, sandbox, fillKey, setSteps } = usePortal();
  const toast = useToast();
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const tabRefs = useRef({});
  const src = samples[lang];

  const onTabKey = (e) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = TABS.findIndex((t) => t[0] === lang);
    const next = TABS[(i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length][0];
    setLang(next);
    tabRefs.current[next].focus();
  };

  const runSandbox = () => {
    if (!sandbox) { toast("Turn on Sandbox Mode to send test requests safely", "error"); return; }
    setSending(true);
    // Creates a real test-mode payment through the gateway (no money moves).
    api.runSandboxRequest({ language: lang, endpoint: "payments.create" }).then((res) => {
      setSending(false);
      setResult(res);
      toast(res.status + " Created · " + res.body.id + " · " + res.latency_ms + " ms");
      return api.completeOnboardingStep("first_request").then((steps) => setSteps(steps, "first_request"));
    }).catch((err) => { setSending(false); toast(err.message || "Sandbox request failed", "error"); });
  };

  return (
    <div className="code-panel" id="sandbox">
      <div className="code-panel__bar">
        <div className="tabs" role="tablist" aria-label="Code language" id="codeTabs" onKeyDown={onTabKey}>
          {TABS.map(([key, label]) => {
            const on = key === lang;
            return (
              <button
                key={key}
                ref={(el) => { tabRefs.current[key] = el; }}
                role="tab"
                className={"tab" + (on ? " is-active" : "")}
                data-lang={key}
                aria-selected={on ? "true" : "false"}
                tabIndex={on ? 0 : -1}
                onClick={() => setLang(key)}
              >
                {label}
              </button>
            );
          })}
        </div>
        <CopyButton id="copyCode" icon="i-copy" message="Code sample copied" getText={() => fillKey(src || "", true)} />
      </div>
      <pre className="code" tabIndex={0}><code id="codeBlock">{src && <CodeLines src={fillKey(src)} lang={lang} />}</code></pre>
      {result && result.body.checkout_url && (
        <p className="code-panel__result" role="status">
          Test payment <code>{result.body.id}</code> is <strong>{result.body.status}</strong>. <a href={result.body.checkout_url} target="_blank" rel="noopener noreferrer">Open its checkout page</a> to complete it with a sandbox account.
        </p>
      )}
      <button className="btn btn--purple btn--pill code-panel__run" id="runSandbox" disabled={sending} onClick={runSandbox}>
        {sending ? "Sending request…" : (
          <>
            <span className="play play--light"><PlayGlyph /></span>
            Try in Sandbox <Icon id="i-arrow-right" className="icon--sm" />
          </>
        )}
      </button>
    </div>
  );
}
