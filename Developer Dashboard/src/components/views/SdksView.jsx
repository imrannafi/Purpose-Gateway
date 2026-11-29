import { flushSync } from "react-dom";
import Icon from "../common/Icon";
import ActionButton from "../common/ActionButton";
import CopyButton from "../common/CopyButton";
import { ViewLoading, ViewSection } from "./shared";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { useAsyncData } from "../../hooks/useAsyncData";

const LANG_LABEL = { curl: "cURL", node: "Node.js", python: "Python", php: "PHP" };

export default function SdksView() {
  const { openView, closeView, setLang } = usePortal();
  const toast = useToast();
  const { data: libs, error } = useAsyncData(() => api.getSdkLibraries());
  if (!libs) return <ViewLoading error={error} />;

  const showSample = (lang) => {
    // Commit the new sample before measuring, so the panel is centred at its new height.
    flushSync(() => {
      closeView();
      setLang(lang);
    });
    document.getElementById("sandbox").scrollIntoView({ behavior: "smooth", block: "center" });
    toast("Showing the " + LANG_LABEL[lang] + " sample");
  };

  return (
    <ViewSection
      description={<>Official, open-source client libraries. Prefer raw HTTP? Every endpoint works with cURL — see the <button type="button" className="link-btn" data-action="open-view" data-view="docs" onClick={() => openView("docs")}>API Documentation</button>.</>}
    >
      <div className="v-list">
        {libs.map((l) => (
          <div className="v-item" key={l.language}>
            <div className="v-item__top"><span className="v-item__title">{l.display_name}</span><span className="badge badge--test">v{l.latest_version}</span></div>
            <div className="v-item__meta">{l.package_name}</div>
            <div className="doc v-code">
              <pre><CopyButton data-action="copy-text" data-text={l.install_command} text={l.install_command} /><code>{l.install_command}</code></pre>
            </div>
            <div className="v-actions">
              <ActionButton icon="i-code" label="Show code sample" data-action="sdk-sample" data-lang={l.language} onClick={() => showSample(l.language)} />
              {l.repository_url && (
                <a className="btn btn--sm btn--ghost" href={l.repository_url} target="_blank" rel="noopener noreferrer"><Icon id="i-external" className="icon--sm" /><span>Source code</span></a>
              )}
            </div>
          </div>
        ))}
      </div>
    </ViewSection>
  );
}
