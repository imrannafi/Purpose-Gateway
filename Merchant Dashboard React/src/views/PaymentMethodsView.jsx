import { useCallback, useState } from "react";
import api from "../services/api.js";
import { money } from "../lib/format.js";
import { useViewLoader } from "../hooks/index.js";
import { useAppData } from "../context/AppDataContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import LogoMark from "../components/ui/LogoMark.jsx";
import SummaryStats from "../components/ui/SummaryStats.jsx";

const PAYMENT_CATEGORIES = {
  mobile_banking: "Mobile banking",
  card: "Card",
  bank_transfer: "Bank transfer",
};

function feeText(provider) {
  const percent = Number(provider.fee_percent);
  const rate = Number.isFinite(percent) ? `${percent.toFixed(percent % 1 ? 2 : 1)}%` : "Not listed";
  const fixed = Number(provider.fixed_fee_minor) > 0 ? ` + ${money(provider.fixed_fee_minor, true)}` : "";
  return rate + fixed;
}

const activeProvidersFor = (providers, category) =>
  providers.filter((p) => p.status === "active" && p.availability === "available" && p.method_code === category);

/** What each <select> shows for a snapshot: the saved provider if it's still selectable, else "No preference". */
function selectionFromSnapshot(snapshot, providers) {
  return Object.fromEntries(Object.keys(PAYMENT_CATEGORIES).map((category) => {
    const saved = (snapshot && snapshot[category]) || "";
    return [category, activeProvidersFor(providers, category).some((p) => p.code === saved) ? saved : ""];
  }));
}

function ProviderCard({ provider, busy, onConnect, onToggle }) {
  const connected = Boolean(provider.status);
  const active = provider.status === "active";
  const available = provider.availability === "available";
  const statusText = !available ? (provider.availability_label || "Unavailable")
    : provider.status === "pending" ? "Setup pending"
      : active ? "Enabled" : connected ? "Disabled" : "Not connected";
  const statusClass = !available || provider.status === "pending" ? "status--pending" : active ? "status--success" : "";

  let action;
  if (!connected || provider.status === "pending") {
    action = <button className="btn btn--primary btn--sm" type="button" disabled={!available || busy} onClick={onConnect}>{connected ? "Complete setup" : "Connect"}</button>;
  } else {
    action = (
      <button className={"switch " + (active ? "is-on" : "")} type="button" role="switch" aria-checked={active} aria-label={`${active ? "Disable" : "Enable"} ${provider.name}`} disabled={!available || busy} onClick={onToggle}>
        <span></span>
      </button>
    );
  }

  return (
    <article className="payment-provider card">
      <div className="payment-provider__head">
        <span className="gw__logo"><LogoMark code={provider.code} logoUrl={provider.logo_url} /></span>
        <span className={"payment-provider__status status " + statusClass}>{statusText}</span>
      </div>
      <h3>{provider.name}</h3>
      <p className="muted payment-provider__type">{PAYMENT_CATEGORIES[provider.method_code] || provider.method_code || "Payment method"}</p>
      <dl className="payment-provider__details">
        <div><dt>Availability</dt><dd><span className={"availability-dot " + (available ? "is-available" : "")}></span>{provider.availability_label || (available ? "Operational" : "Unavailable")}</dd></div>
        <div><dt>Transaction fee</dt><dd>{feeText(provider)}</dd></div>
        {provider.availability_note && <div className="payment-provider__note">{provider.availability_note}</div>}
      </dl>
      <div className="payment-provider__actions">{action}</div>
    </article>
  );
}

export default function PaymentMethodsView({ active }) {
  const { ready, invalidate } = useAppData();
  const { toast } = useToast();
  const [providers, setProviders] = useState(null);
  const [snapshot, setSnapshot] = useState(null);
  const [selection, setSelection] = useState({});
  const [busyCode, setBusyCode] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [list, preferences] = await Promise.all([api.getPaymentProviders(), api.getPaymentPreferences()]);
      const snap = { ...preferences };
      setProviders(list);
      setSnapshot(snap);
      setSelection(selectionFromSnapshot(snap, list));
    } catch (err) {
      console.error(err);
      toast("Couldn't load payment methods.", "error");
    }
  }, [toast]);

  useViewLoader(active, load, ready);

  const runProviderAction = async (provider, kind) => {
    setBusyCode(provider.code);
    try {
      if (kind === "connect") {
        await api.connectGateway(provider.code);
        toast("Payment provider connected");
      } else {
        await api.updateGatewayStatus(provider.code, provider.status === "active" ? "inactive" : "active");
        toast(provider.status === "active" ? "Payment method disabled" : "Payment method enabled");
      }
      await load();
      invalidate("gateways");
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't update payment provider.", "error");
    } finally {
      setBusyCode(null);
    }
  };

  const unchanged = !snapshot || JSON.stringify(selection) === JSON.stringify(Object.fromEntries(Object.keys(PAYMENT_CATEGORIES).map((c) => [c, snapshot[c]])));

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setSaving(true);
    try {
      const saved = { ...await api.updatePaymentPreferences(selection) };
      setSnapshot(saved);
      setSelection(selectionFromSnapshot(saved, providers));
      toast("Payment preferences saved");
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't save payment preferences.", "error");
    } finally {
      setSaving(false);
    }
  };

  const onReset = (e) => {
    e.preventDefault();
    if (!snapshot) return;
    setSelection(selectionFromSnapshot(snapshot, providers));
  };

  const list = providers || [];

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="payment-methods" aria-label="Payment management">
      <SummaryStats id="paymentMethodSummary" stats={providers ? [
        { label: "Connected", value: list.filter((p) => Boolean(p.status)).length, hint: "providers" },
        { label: "Enabled", value: list.filter((p) => p.status === "active").length, hint: "accepting payments" },
        { label: "Available", value: list.filter((p) => p.availability === "available").length, hint: "providers operational" },
      ] : []} />
      <article className="card section-card">
        <div className="card__head">
          <div><h2 className="card__title">Connected payment providers</h2><p className="muted section-hint">Connect providers, enable or disable methods, view availability and transaction fees, and choose preferred providers.</p></div>
        </div>
        <div className="payment-provider-grid" id="paymentProviders" aria-live="polite">
          {providers && (list.length ? list.map((provider) => (
            <ProviderCard key={provider.code} provider={provider} busy={busyCode === provider.code}
              onConnect={() => runProviderAction(provider, "connect")} onToggle={() => runProviderAction(provider, "toggle")} />
          )) : <p className="muted">No payment providers are available.</p>)}
        </div>
      </article>
      <article className="card section-card">
        <div className="card__head"><div><h2 className="card__title">Payment preferences</h2><p className="muted section-hint">Choose a preferred provider for each payment type. Customers can still use any enabled method.</p></div></div>
        <form id="paymentPreferencesForm" className="settings-form" onSubmit={onSubmit} onReset={onReset}>
          <div className="settings-form__grid" id="paymentPreferenceFields">
            {providers && Object.entries(PAYMENT_CATEGORIES).map(([category, label]) => {
              const options = activeProvidersFor(list, category);
              return (
                <div key={category} className="field"><label htmlFor={`preferred-${category}`}>Preferred {label.toLowerCase()} provider</label>
                  <select id={`preferred-${category}`} name={category} disabled={!options.length} value={selection[category] || ""} onChange={(e) => setSelection((s) => ({ ...s, [category]: e.target.value }))}>
                    <option value="">No preference</option>
                    {options.map((provider) => <option key={provider.code} value={provider.code}>{provider.name}</option>)}
                  </select>
                  <span className="field__hint">{options.length ? "Used as the default option for this payment type." : "Connect and enable an available provider to set a preference."}</span>
                </div>
              );
            })}
          </div>
          <div className="form-actions"><button className="btn btn--primary" type="submit" disabled={unchanged || saving}>Save preferences</button><button className="btn btn--ghost" type="reset">Discard</button></div>
        </form>
      </article>
      <p className="payment-fee-note">Transaction fees shown are illustrative merchant rates. Final fees are confirmed by your provider and may vary by plan or transaction.</p>
    </section>
  );
}
