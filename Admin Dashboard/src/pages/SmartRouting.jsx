import { useEffect, useState } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import EmptyRow from '../components/common/EmptyRow.jsx';
import ProviderLogo from '../components/common/ProviderLogo.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData } from '../hooks/usePageData.js';
import { fmtDateTime, money, nfIN } from '../lib/format.js';
import { PROVIDER_TYPE_GROUPS, routingMethodMeta } from '../lib/labels.js';

const newRuleKey = () => `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const toRuleState = (rule) => ({
  key: rule.id || newRuleKey(),
  method: rule.method,
  minAmount: String(rule.minAmount ?? 0),
  maxAmount: rule.maxAmount == null ? '' : String(rule.maxAmount),
  primaryProviderId: rule.primaryProviderId || '',
  fallbackProviderId: rule.fallbackProviderId || '',
});

/** <option>s for a provider select; `type` limits the list to compatible providers. */
function RoutingProviderOptions({ providers, type = '' }) {
  return (
    <>
      <option value="">{type ? 'Select provider' : 'No fallback'}</option>
      {providers.filter((provider) => !type || provider.type === type).map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}
    </>
  );
}

function RoutingRuleRow({ rule, providers, index, total, onChange, onMove, onRemove }) {
  const meta = routingMethodMeta[rule.method] || routingMethodMeta.any;
  const candidates = meta.type ? providers.filter((provider) => provider.type === meta.type) : providers;
  const set = (field) => (event) => onChange(rule.key, { [field]: event.target.value });
  return (
    <article className="routing-rule-row">
      <label>Payment method<select name="method" value={rule.method} onChange={(event) => onChange(rule.key, { method: event.target.value, primaryProviderId: '', fallbackProviderId: '' })}>
        {Object.entries(routingMethodMeta).map(([value, item]) => <option key={value} value={value}>{item.label}</option>)}
      </select></label>
      <label>Minimum (BDT)<input name="minAmount" type="number" min="0" step="1" required value={rule.minAmount} onChange={set('minAmount')} /></label>
      <label>Maximum (BDT)<input name="maxAmount" type="number" min="0" step="1" value={rule.maxAmount} onChange={set('maxAmount')} placeholder="No upper limit" /></label>
      <label>Primary provider<select name="primaryProviderId" required value={rule.primaryProviderId} onChange={set('primaryProviderId')}><RoutingProviderOptions providers={candidates} type={meta.type} /></select></label>
      <label>Fallback provider<select name="fallbackProviderId" value={rule.fallbackProviderId} onChange={set('fallbackProviderId')}><RoutingProviderOptions providers={candidates} type={meta.type} /></select></label>
      <div className="routing-rule-actions">
        <button type="button" className="merchant-icon-action" aria-label="Move routing rule up" disabled={index === 0} onClick={() => onMove(index, -1)}><Icon name="up" /></button>
        <button type="button" className="merchant-icon-action" aria-label="Move routing rule down" disabled={index === total - 1} onClick={() => onMove(index, 1)}><Icon name="down" /></button>
        <button type="button" className="merchant-icon-action routing-rule-remove" aria-label="Remove routing rule" onClick={() => onRemove(rule.key)}><Icon name="x" /></button>
      </div>
    </article>
  );
}

/** Rendered once per loaded snapshot; owns the editable rule list. */
function SmartRoutingView({ data, onSaved }) {
  const { toast } = useApp();
  const { config, providers, decisions, analytics } = data;
  const enabled = providers.filter((provider) => provider.isEnabled);
  const [rules, setRules] = useState(() => config.rules.map(toRuleState));

  const priorityGroups = PROVIDER_TYPE_GROUPS.map(({ type, title }) => {
    const group = enabled.filter((provider) => provider.type === type);
    if (!group.length) return null;
    const primary = group.find((provider) => provider.priority === 'primary') || group[0];
    const fallback = group.find((provider) => provider.id === primary.fallbackProviderId)
      || group.find((provider) => provider.id !== primary.id && provider.priority === 'fallback');
    return { type, title, group, primary, fallback };
  }).filter(Boolean);

  const updateRule = (key, changes) => setRules((current) => current.map((rule) => (rule.key === key ? { ...rule, ...changes } : rule)));
  const moveRule = (index, delta) => setRules((current) => {
    const next = [...current];
    const target = index + delta;
    if (target < 0 || target >= next.length) return current;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });
  const removeRule = (key) => setRules((current) => current.filter((rule) => rule.key !== key));
  const addRule = () => setRules((current) => [...current, toRuleState({ method: 'any', minAmount: 0, maxAmount: null, primaryProviderId: '', fallbackProviderId: '' })]);

  const onSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      const providersData = await DataService.getProviderRecords();
      const providerTypeById = new Map(providersData.map((provider) => [provider.id, provider.type]));
      const ruleInput = rules.map((rule, index) => ({
        id: rule.key.startsWith('new-') ? `route_${Date.now()}_${index}` : rule.key,
        method: rule.method, methodType: routingMethodMeta[rule.method]?.type || '',
        minAmount: Number(rule.minAmount),
        maxAmount: rule.maxAmount === '' ? null : Number(rule.maxAmount),
        primaryProviderId: rule.primaryProviderId,
        fallbackProviderId: rule.fallbackProviderId,
      }));
      const priorityRoutes = priorityGroups.map(({ type }) => ({
        type,
        primaryProviderId: form.elements[`priorityPrimary-${type}`].value,
        fallbackProviderId: form.elements[`priorityFallback-${type}`].value,
      }));
      priorityRoutes.forEach((route) => {
        if (!route.primaryProviderId || (route.fallbackProviderId && route.fallbackProviderId === route.primaryProviderId)) throw new Error('Choose a primary and a different fallback provider');
      });
      ruleInput.forEach((rule) => {
        if (rule.method !== 'any' && providerTypeById.get(rule.primaryProviderId) !== rule.methodType) throw new Error(`${routingMethodMeta[rule.method].label} must use a compatible provider`);
        if (rule.fallbackProviderId === rule.primaryProviderId) throw new Error('Primary and fallback providers must be different');
        if (rule.fallbackProviderId && rule.method !== 'any' && providerTypeById.get(rule.fallbackProviderId) !== rule.methodType) throw new Error(`${routingMethodMeta[rule.method].label} must use a compatible fallback provider`);
        if (rule.maxAmount !== null && rule.maxAmount < rule.minAmount) throw new Error('Maximum amount cannot be less than minimum amount');
      });
      const providerLimits = enabled.map((provider) => ({
        id: provider.id,
        transactionLimit: Number(form.elements[`routing-tx-${provider.id}`].value),
        dailyLimit: Number(form.elements[`routing-daily-${provider.id}`].value),
      }));
      await DataService.saveRoutingConfig({
        autoFailover: form.elements.autoFailover.checked, priorityRoutes, rules: ruleInput, providerLimits,
      });
      toast('Smart routing configuration saved');
      await onSaved();
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to save routing configuration');
    }
  };

  return (
    <>
      <header className="provider-page-head routing-page-head">
        <div><p className="merchant-eyebrow">PAYMENT OPERATIONS</p><h1>Smart Routing Management</h1><p>Set provider priorities and rules, manage failover, and monitor routing performance.</p></div>
        <span className="merchant-demo-note"><Icon name="alert" /> Live data · last 30 days</span>
      </header>
      <div className="merchant-summary routing-summary">
        <SummaryCard icon="route" color="blue" label="Routed transactions" value={nfIN.format(analytics.routedTransactions)} />
        <SummaryCard icon="check" color="green" label="Routing success rate" value={`${Number(analytics.successRate).toFixed(1)}%`} />
        <SummaryCard icon="pulse" color="violet" label="Automatic failovers" value={nfIN.format(analytics.failovers)} />
        <SummaryCard icon="clock" color="amber" label="Average decision time" value={`${nfIN.format(analytics.avgDecisionMs)} ms`} />
      </div>
      <form id="smartRoutingForm" onSubmit={onSubmit}>
        <section className="card routing-config-panel">
          <header className="card__head"><div><h2><Icon name="route" className="h-ico h-ico--violet" />Provider priorities</h2><p className="card__sub">Choose a primary and optional fallback provider by provider type.</p></div></header>
          <div className="routing-priority-grid">
            {priorityGroups.length
              ? priorityGroups.map(({ type, title, group, primary, fallback }) => (
                <article key={type} className="routing-priority-group">
                  <h3>{title}</h3>
                  <label>Primary provider<select name={`priorityPrimary-${type}`} defaultValue={primary.id}><RoutingProviderOptions providers={group} type={type} /></select></label>
                  <label>Fallback provider<select name={`priorityFallback-${type}`} defaultValue={fallback?.id || ''}><RoutingProviderOptions providers={group} type={type} /></select></label>
                </article>
              ))
              : <p className="provider-empty">Enable providers to configure priorities.</p>}
          </div>
          <label className="routing-failover-toggle"><input type="checkbox" name="autoFailover" defaultChecked={config.autoFailover} /><span><strong>Enable automatic failover</strong><small>Route eligible retries to the configured fallback when the primary provider is unavailable.</small></span></label>
        </section>
        <section className="card routing-config-panel">
          <header className="card__head"><div><h2><Icon name="card" className="h-ico h-ico--blue" />Payment method and amount rules</h2><p className="card__sub">Rules are evaluated from top to bottom; place specific conditions before broad ones.</p></div><button type="button" className="merchant-btn" onClick={addRule}><Icon name="plus" /> Add rule</button></header>
          <div className="routing-rule-list">
            {rules.length
              ? rules.map((rule, index) => (
                <RoutingRuleRow key={rule.key} rule={rule} providers={enabled} index={index} total={rules.length} onChange={updateRule} onMove={moveRule} onRemove={removeRule} />
              ))
              : <p className="provider-empty">No routing rules yet. Add a rule to route payments.</p>}
          </div>
        </section>
        <section className="card routing-config-panel">
          <header className="card__head"><div><h2><Icon name="dollar" className="h-ico h-ico--violet" />Provider-specific transaction limits</h2><p className="card__sub">Set maximum transaction and daily volume per enabled provider in BDT.</p></div></header>
          <div className="merchant-table-wrap"><table className="merchant-table routing-limits-table"><thead><tr><th>Provider</th><th>Per-transaction limit (BDT)</th><th>Daily limit (BDT)</th></tr></thead><tbody>
            {enabled.length
              ? enabled.map((provider) => (
                <tr key={provider.id}>
                  <td><span className="routing-provider-cell"><ProviderLogo code={provider.code} /><strong>{provider.name}</strong></span></td>
                  <td><label className="sr-only" htmlFor={`routing-tx-${provider.id}`}>{provider.name} per-transaction limit</label><input id={`routing-tx-${provider.id}`} name={`routing-tx-${provider.id}`} type="number" min="1" step="1" required defaultValue={provider.transactionLimit} /></td>
                  <td><label className="sr-only" htmlFor={`routing-daily-${provider.id}`}>{provider.name} daily limit</label><input id={`routing-daily-${provider.id}`} name={`routing-daily-${provider.id}`} type="number" min="1" step="1" required defaultValue={provider.dailyLimit} /></td>
                </tr>
              ))
              : <EmptyRow colSpan={3}>Enable a provider to configure its limits.</EmptyRow>}
          </tbody></table></div>
        </section>
        <div className="routing-save-bar"><span>Saved to routing rules, provider limits and platform settings.</span><button type="submit" className="merchant-btn merchant-btn--primary">Save routing configuration</button></div>
      </form>
      <section className="card routing-analytics-panel">
        <header className="card__head"><div><h2><Icon name="bars" className="h-ico h-ico--green" />Routing performance analytics</h2><p className="card__sub">Routing outcomes from the last 30 days of transactions and recent provider decisions.</p></div></header>
        <div className="routing-analytics-grid">
          <article><span>Primary provider selections</span><strong>{nfIN.format(analytics.primarySelections)}</strong></article>
          <article><span>Failover success rate</span><strong>{Number(analytics.failoverSuccessRate).toFixed(1)}%</strong></article>
          <article><span>Automatic failovers</span><strong>{nfIN.format(analytics.failovers)}</strong></article>
          <article><span>Routing success rate</span><strong>{Number(analytics.successRate).toFixed(1)}%</strong></article>
        </div>
        <div className="merchant-table-wrap"><table className="merchant-table routing-decisions-table"><thead><tr><th>Time</th><th>Transaction</th><th>Payment method</th><th>Amount</th><th>Primary</th><th>Selected provider</th><th>Decision</th></tr></thead><tbody>
          {decisions.map((decision, index) => (
            <tr key={`${decision.transactionId}-${index}`}><td data-label="Time">{fmtDateTime(decision.at)}</td><td data-label="Transaction">{decision.transactionId}</td><td data-label="Payment method">{decision.method}</td><td data-label="Amount">{money.format(decision.amount)}</td><td data-label="Primary">{decision.primaryProvider}</td><td data-label="Selected provider">{decision.selectedProvider}</td><td data-label="Decision">{decision.outcome}</td></tr>
          ))}
        </tbody></table></div>
      </section>
    </>
  );
}

export default function SmartRouting() {
  const { reportError } = useApp();
  const [data, load] = usePageData(() => DataService.getRoutingConfig());
  useEffect(() => { load().catch(reportError('Failed to load smart routing configuration')); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data) return <Skeleton />;
  return <SmartRoutingView data={data} onSaved={load} />;
}
