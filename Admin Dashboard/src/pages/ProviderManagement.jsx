import { useEffect, useRef, useState } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import Dialog from '../components/common/Dialog.jsx';
import ProviderLogo, { hasProviderLogo } from '../components/common/ProviderLogo.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData, useEscape } from '../hooks/usePageData.js';
import { sessionState } from '../state/sessionState.js';
import { fmtDateTime, money, nfIN } from '../lib/format.js';
import { PROVIDER_TYPE_GROUPS, providerStatusClass, providerStatusLabel, providerTypeLabel } from '../lib/labels.js';

const SAME_PROVIDER_ERROR = 'Primary and fallback providers must be different';

function ProviderMark({ provider, large = false }) {
  return (
    <span className={`provider-manage-logo${large ? ' provider-manage-logo--large' : ''}`}>
      {hasProviderLogo(provider.code) ? <ProviderLogo code={provider.code} /> : provider.name.slice(0, 1)}
    </span>
  );
}

function ProviderOptions({ providers, omit = '', includeNone = true }) {
  return (
    <>
      {includeNone && <option value="">No fallback</option>}
      {providers.filter((provider) => provider.id !== omit).map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
    </>
  );
}

function ProviderCard({ provider, onConfigure, onToggle }) {
  const badge = provider.isEnabled ? providerStatusLabel(provider.status) : 'Disabled';
  const isPrimary = provider.priority === 'primary';
  return (
    <article className="provider-manage-card">
      <div className="provider-manage-card__head">
        <div className="provider-manage-identity"><ProviderMark provider={provider} /><span><strong>{provider.name}</strong><small>{providerTypeLabel(provider.type)} · {provider.code}</small></span></div>
        <span className={`provider-health-badge provider-health-badge--${provider.isEnabled ? providerStatusClass(provider.status) : 'disabled'}`}><i />{badge}</span>
      </div>
      <div className="provider-manage-route">
        <span className={`provider-route-badge ${isPrimary ? 'provider-route-badge--primary' : ''}`}>{isPrimary ? 'Primary route' : 'Fallback provider'}</span>
        <span className={`provider-credentials ${provider.credentialsConfigured ? 'is-configured' : ''}`}><Icon name={provider.credentialsConfigured ? 'shield' : 'excl'} />{provider.credentialsConfigured ? 'Credentials configured' : 'Credentials missing'}</span>
      </div>
      <div className="provider-metrics">
        <div><small>Transactions (30d)</small><strong>{nfIN.format(provider.transactionCount)}</strong></div>
        <div><small>Volume (30d)</small><strong>{money.format(provider.transactionVolume)}</strong></div>
        <div><small>Success</small><strong>{provider.successRate}%</strong></div>
        <div><small>Failures</small><strong>{provider.failureRate}%</strong></div>
      </div>
      <div className="provider-latency"><span>API response time</span><strong>{provider.avgLatencyMs ? `${provider.avgLatencyMs} ms` : 'No data'}</strong></div>
      <div className="provider-manage-actions">
        <button type="button" className="merchant-btn merchant-btn--subtle" onClick={() => onConfigure(provider.id)}>Edit configuration</button>
        <button type="button" className={`merchant-btn ${provider.isEnabled ? 'merchant-btn--reject' : 'merchant-btn--approve'}`} onClick={() => onToggle(provider.id)}>{provider.isEnabled ? 'Disable' : 'Enable'}</button>
      </div>
      <details className="provider-log-details"><summary>Integration logs <span>{provider.logs.length}</span></summary>
        <ul className="provider-log-list">
          {provider.logs.length
            ? provider.logs.slice(0, 5).map((log, index) => <li key={index}><i className={`provider-log-dot provider-log-dot--${log.level}`} /><span>{log.message}</span><time>{fmtDateTime(log.at)}</time></li>)
            : <li className="provider-log-empty">No integration events have been recorded.</li>}
        </ul>
      </details>
    </article>
  );
}

function ProviderConfigDialog({ provider, onSubmit, onClose }) {
  const credentialPlaceholder = provider.credentialsConfigured ? 'Configured · enter to replace' : 'Not configured';
  return (
    <Dialog id="providerConfigDialog" className="provider-config-dialog" labelledBy="providerConfigTitle" onClose={onClose}>
      <header className="merchant-profile-head"><div className="merchant-profile-identity"><ProviderMark provider={provider} large /><div><p className="merchant-eyebrow">PROVIDER CONFIGURATION</p><h2 id="providerConfigTitle">{provider.name}</h2><span className="merchant-profile-meta">{providerTypeLabel(provider.type)} · {provider.code}</span></div></div><button type="button" className="merchant-icon-action" aria-label="Close configuration" onClick={onClose}><Icon name="x" /></button></header>
      <div className="merchant-profile-content">
        <p className="provider-secret-note"><Icon name="shield" /> Credentials are write-only. Existing secret values are never shown. Leave a credential blank to keep it unchanged.</p>
        <form className="provider-config-form" onSubmit={(event) => onSubmit(event, 'edit', provider.id)}>
          <label>Provider name<input name="name" required maxLength={60} defaultValue={provider.name} /></label>
          <label className="provider-form-span">API base URL<input name="apiBaseUrl" type="url" pattern="https://.+" title="Use an HTTPS provider endpoint" required defaultValue={provider.apiBaseUrl || ''} placeholder="https://api.provider.example" /></label>
          <label>API client ID<input name="clientId" type="password" autoComplete="new-password" placeholder={credentialPlaceholder} /></label>
          <label>API secret<input name="clientSecret" type="password" autoComplete="new-password" placeholder={credentialPlaceholder} /></label>
          <label>Per-transaction limit (BDT)<input name="transactionLimit" type="number" min="1" step="1" required defaultValue={provider.transactionLimit} /></label>
          <label>Daily limit (BDT)<input name="dailyLimit" type="number" min="1" step="1" required defaultValue={provider.dailyLimit} /></label>
          <label className="provider-enabled-field"><input name="isEnabled" type="checkbox" defaultChecked={provider.isEnabled} /> Enable provider</label>
          <div className="provider-form-actions provider-form-span"><button type="submit" className="merchant-btn merchant-btn--primary">Save configuration</button><button type="button" className="merchant-btn" onClick={onClose}>Cancel</button></div>
        </form>
      </div>
    </Dialog>
  );
}

export default function ProviderManagement() {
  const { toast, reportError, refresh } = useApp();
  const [addOpen, setAddOpen] = useState(false);
  const addPanelRef = useRef(null);
  const [data, load] = usePageData(async () => {
    const [providers, configProvider] = await Promise.all([
      DataService.getProviderRecords(),
      sessionState.providerModalId ? DataService.getProvider(sessionState.providerModalId) : null,
    ]);
    return { providers, configProvider };
  });
  const render = () => { setAddOpen(false); return load(); };

  useEffect(() => { render().catch(reportError('Failed to load payment provider data')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openAddPanel = () => {
    setAddOpen(true);
    // Wait for the panel to be shown before scrolling to it.
    requestAnimationFrame(() => {
      const panel = addPanelRef.current;
      if (!panel) return;
      panel.scrollIntoView({ behavior: 'smooth', block: 'center' });
      panel.querySelector('[name="name"]').focus();
    });
  };

  const closeConfig = () => {
    sessionState.providerModalId = null;
    render().catch(reportError('Unable to close provider configuration'));
  };
  useEscape(Boolean(data?.configProvider), closeConfig);

  const openConfig = (id) => {
    sessionState.providerModalId = id;
    render().catch(reportError('Unable to load provider configuration'));
  };

  const toggleProvider = async (id) => {
    try {
      const provider = await DataService.getProvider(id);
      if (provider.isEnabled && provider.priority === 'primary') {
        toast('Select another primary provider before disabling this one');
        return;
      }
      if (!provider.isEnabled && !provider.credentialsConfigured) {
        toast('Configure API credentials before enabling this provider');
        return;
      }
      if (provider.isEnabled && !window.confirm(`Disable ${provider.name}? Payments will no longer be routed to this provider.`)) return;
      await DataService.saveProvider(id, { isEnabled: !provider.isEnabled });
      toast(`Provider ${provider.isEnabled ? 'disabled' : 'enabled'}`);
      await render();
      refresh('providers', 'kpis');
    } catch (err) {
      console.error(err); toast('Unable to update provider availability');
    }
  };

  const saveRouting = async (event, groups) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const routes = groups.map(({ type }) => {
        const primaryProviderId = form.elements[`primaryProvider-${type}`].value;
        const fallbackProviderId = form.elements[`fallbackProvider-${type}`].value;
        if (fallbackProviderId && fallbackProviderId === primaryProviderId) throw new Error(SAME_PROVIDER_ERROR);
        return { type, primaryProviderId, fallbackProviderId };
      });
      await DataService.saveProviderRouting(routes);
      toast('Primary and fallback routing saved');
      await render();
    } catch (err) {
      console.error(err);
      toast(err.message === SAME_PROVIDER_ERROR ? err.message : 'Unable to save provider configuration');
    }
  };

  const saveProvider = async (event, mode, providerId) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const values = new FormData(form);
      const transactionLimit = Number(values.get('transactionLimit'));
      const dailyLimit = Number(values.get('dailyLimit'));
      if (!Number.isFinite(transactionLimit) || !Number.isFinite(dailyLimit) || transactionLimit <= 0 || dailyLimit < transactionLimit) {
        toast('Daily limit must be at least the per-transaction limit');
        return;
      }
      const name = String(values.get('name') || '').trim();
      const code = mode === 'create' ? String(values.get('code') || '').trim().toLowerCase() : undefined;
      if (mode === 'create' && !/^[a-z0-9_]{2,24}$/.test(code)) {
        toast('Provider code must be 2–24 letters, numbers, or underscores');
        return;
      }
      const clientId = String(values.get('clientId') || '').trim();
      const clientSecret = String(values.get('clientSecret') || '').trim();
      if ((clientId || clientSecret) && !(clientId && clientSecret)) {
        toast('Enter both API client ID and secret together');
        return;
      }
      const existingProvider = providerId ? await DataService.getProvider(providerId) : null;
      const changes = {
        name, type: existingProvider ? existingProvider.type : String(values.get('type')), apiBaseUrl: String(values.get('apiBaseUrl')).trim(),
        transactionLimit, dailyLimit, credentials: { clientId, clientSecret },
      };
      if (mode === 'create') {
        const existing = await DataService.getProviderRecords();
        if (existing.some((provider) => provider.code.toLowerCase() === code)) {
          toast('A provider with this code already exists');
          return;
        }
        changes.code = code;
        await DataService.saveProvider(null, changes);
        toast('Provider added in disabled state');
        await render();
      } else {
        const provider = existingProvider;
        const isEnabled = form.elements.isEnabled.checked;
        if (isEnabled && !provider.credentialsConfigured && !(clientId && clientSecret)) {
          toast('Configure API credentials before enabling this provider');
          return;
        }
        if (provider.isEnabled && !isEnabled && provider.priority === 'primary') {
          toast('Select another primary provider before disabling this one');
          return;
        }
        changes.isEnabled = isEnabled;
        await DataService.saveProvider(providerId, changes);
        toast('Provider configuration saved');
        sessionState.providerModalId = null;
        await render();
        refresh('providers', 'kpis');
      }
    } catch (err) {
      console.error(err);
      toast(err.message === SAME_PROVIDER_ERROR ? err.message : 'Unable to save provider configuration');
    }
  };

  if (!data) return <Skeleton />;
  const { providers, configProvider } = data;
  const enabled = providers.filter((provider) => provider.isEnabled);
  const measured = enabled.filter((provider) => provider.transactionCount > 0);
  const totals = providers.reduce((summary, provider) => ({
    transactions: summary.transactions + provider.transactionCount,
    volume: summary.volume + provider.transactionVolume,
    latency: summary.latency + (provider.isEnabled && provider.transactionCount > 0 ? provider.avgLatencyMs : 0),
    success: summary.success + (provider.isEnabled && provider.transactionCount > 0 ? provider.successRate : 0),
    failure: summary.failure + (provider.isEnabled && provider.transactionCount > 0 ? provider.failureRate : 0),
  }), { transactions: 0, volume: 0, latency: 0, success: 0, failure: 0 });
  const avgLatency = measured.length ? Math.round(totals.latency / measured.length) : 0;
  const avgSuccess = measured.length ? (totals.success / measured.length).toFixed(1) : '0.0';
  const avgFailure = measured.length ? (totals.failure / measured.length).toFixed(1) : '0.0';
  const routeGroups = PROVIDER_TYPE_GROUPS.map(({ type, title }) => {
    const group = enabled.filter((provider) => provider.type === type);
    if (!group.length) return null;
    const primary = group.find((provider) => provider.priority === 'primary') || group[0];
    const fallback = group.find((provider) => provider.id === primary.fallbackProviderId)
      || group.find((provider) => provider.id !== primary.id && provider.priority === 'fallback');
    return { type, title, group, primary, fallback };
  }).filter(Boolean);

  return (
    <>
      <header className="provider-page-head">
        <div><p className="merchant-eyebrow">PAYMENT OPERATIONS</p><h1>Payment Provider Management</h1><p>Configure provider connections, routing, limits, and integration health.</p></div>
        <div className="provider-page-actions"><span className="merchant-demo-note"><Icon name="alert" /> Demo workspace · changes reset on reload</span><button type="button" className="merchant-btn merchant-btn--primary provider-add-button" onClick={openAddPanel}><Icon name="plus" /> Add provider</button></div>
      </header>
      <div className="merchant-summary provider-summary">
        <SummaryCard icon="server" color="blue" label="Enabled providers" value={`${nfIN.format(enabled.length)} / ${nfIN.format(providers.length)}`} />
        <SummaryCard icon="card" color="green" label="Provider transactions" value={nfIN.format(totals.transactions)} />
        <SummaryCard icon="pulse" color="violet" label="Average response time" value={`${avgLatency} ms`} />
        <SummaryCard icon="check" color="amber" label="Success / failure" value={`${avgSuccess}% / ${avgFailure}%`} />
      </div>
      <section className="card provider-routing-panel">
        <header className="card__head"><div><h2><Icon name="route" className="h-ico h-ico--violet" />Primary and Fallback Routing</h2><p className="card__sub">Choose an enabled primary provider and an optional fallback for each payment type.</p></div></header>
        <form id="providerRoutingForm" className="provider-routing-form" onSubmit={(event) => saveRouting(event, routeGroups)}>
          {routeGroups.length
            ? routeGroups.map(({ type, title, group, primary, fallback }) => (
              <div key={type} className="provider-route-group">
                <h3>{title}</h3>
                <label>Primary provider<select name={`primaryProvider-${type}`} defaultValue={primary.id}><ProviderOptions providers={group} includeNone={false} /></select></label>
                <label>Fallback provider<select name={`fallbackProvider-${type}`} defaultValue={fallback?.id || ''}><ProviderOptions providers={group} omit={primary.id} /></select></label>
              </div>
            ))
            : <p className="provider-empty">Enable providers to configure routing priorities.</p>}
          {routeGroups.length > 0 && <button type="submit" className="merchant-btn merchant-btn--primary">Save routing</button>}
        </form>
      </section>
      <section className="provider-card-list" aria-label="Payment provider configuration">
        {providers.length
          ? providers.map((provider) => <ProviderCard key={provider.id} provider={provider} onConfigure={openConfig} onToggle={toggleProvider} />)
          : <div className="card provider-empty">No providers configured yet. Add one to get started.</div>}
      </section>
      <section className="card provider-add-panel" id="providerAddPanel" hidden={!addOpen} ref={addPanelRef}>
        <header className="card__head"><div><h2><Icon name="plus" className="h-ico h-ico--blue" />Add a payment provider</h2><p className="card__sub">New providers start disabled until configuration and connectivity are verified.</p></div><button type="button" className="merchant-icon-action" aria-label="Close add provider form" onClick={() => setAddOpen(false)}><Icon name="x" /></button></header>
        <form className="provider-config-form" onSubmit={(event) => saveProvider(event, 'create', null)}>
          <label>Provider name<input name="name" required maxLength={60} placeholder="e.g. Example Pay" /></label>
          <label>Provider code<input name="code" required maxLength={24} pattern="[a-z0-9_]+" placeholder="example_pay" /></label>
          <label>Payment type<select name="type" required><option value="mfs">Mobile financial service</option><option value="card">Card network</option><option value="wallet">Digital wallet</option><option value="bank">Bank transfer</option></select></label>
          <label>API base URL<input name="apiBaseUrl" type="url" pattern="https://.+" title="Use an HTTPS provider endpoint" required placeholder="https://api.provider.example" /></label>
          <label>API client ID<input name="clientId" type="password" autoComplete="new-password" placeholder="Enter client ID (optional)" /></label>
          <label>API secret<input name="clientSecret" type="password" autoComplete="new-password" placeholder="Enter secret (optional)" /></label>
          <label>Per-transaction limit (BDT)<input name="transactionLimit" type="number" min="1" step="1" required defaultValue="100000" /></label>
          <label>Daily limit (BDT)<input name="dailyLimit" type="number" min="1" step="1" required defaultValue="500000" /></label>
          <div className="provider-form-actions"><button type="submit" className="merchant-btn merchant-btn--primary">Add provider</button><button type="button" className="merchant-btn" onClick={() => setAddOpen(false)}>Cancel</button></div>
        </form>
      </section>
      {configProvider && <ProviderConfigDialog provider={configProvider} onSubmit={saveProvider} onClose={closeConfig} />}
    </>
  );
}
