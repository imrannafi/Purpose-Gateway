import { useState } from "react";
import ActionButton from "../common/ActionButton";
import Select from "../common/Select";
import { ViewLoading, ViewSection, submitWith } from "./shared";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";
import { useAsyncData } from "../../hooks/useAsyncData";
import { setHash } from "../../lib/hash";

const LANGUAGES = [["curl", "cURL"], ["node", "Node.js"], ["python", "Python"], ["php", "PHP"]];
const RANGES = [["7d", "Last 7 Days"], ["30d", "Last 30 Days"], ["90d", "Last 90 Days"]];

function SettingRow({ title, description, children }) {
  return (
    <div className="v-setting">
      <div><strong>{title}</strong><span className="v-muted">{description}</span></div>
      {children}
    </div>
  );
}

export default function SettingsView() {
  const { applyPreferences } = usePortal();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const { data: p, error } = useAsyncData(() => api.getPreferences());
  if (!p) return <ViewLoading error={error} />;

  const onSubmit = submitWith(setSaving, (form) => {
    const f = form.elements;
    return api.updatePreferences({
      sandbox_mode: f.sandbox_mode.checked,
      default_code_language: f.default_code_language.value,
      default_usage_range: f.default_usage_range.value
    }).then((prefs) => { applyPreferences(prefs); toast("Preferences saved"); })
      .catch(() => toast("Couldn't save preferences", "error"));
  });

  // Reloading is intentional: it restarts the app from the seed data. The promise never settles.
  const reset = () => api.resetDemoData().then(() => { setHash(""); location.reload(); return new Promise(() => {}); });

  return (
    <>
      <ViewSection title="Preferences" description="Saved to your profile and applied on every visit.">
        <form className="v-form" data-form="settings" onSubmit={onSubmit}>
          <SettingRow title="Sandbox mode" description="Use test keys and the sandbox by default.">
            <input type="checkbox" className="switch" role="switch" name="sandbox_mode" aria-label="Sandbox mode" defaultChecked={!!p.sandbox_mode} />
          </SettingRow>
          <SettingRow title="Default code language" description="Tab shown first in code samples.">
            <Select name="default_code_language" defaultValue={p.default_code_language || "curl"} options={LANGUAGES} />
          </SettingRow>
          <SettingRow title="Default usage range" description="Range shown in the API Usage Overview.">
            <Select name="default_usage_range" defaultValue={p.default_usage_range || "30d"} options={RANGES} />
          </SettingRow>
          <div className="v-form__foot"><button type="submit" className="btn btn--blue btn--sm" disabled={saving}>{saving ? "Saving…" : "Save preferences"}</button></div>
        </form>
      </ViewSection>
      <ViewSection title="Demo data" description="Everything you change in this portal is stored in this browser. Resetting restores the original keys, webhooks, tickets and settings.">
        <ActionButton icon="i-trash" label="Reset demo data" className="btn--danger" confirm="Click again to reset everything" busyLabel="Resetting…" data-action="reset-data" onClick={reset} />
      </ViewSection>
    </>
  );
}
