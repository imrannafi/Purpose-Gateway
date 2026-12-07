import { useEffect } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import EmptyRow from '../components/common/EmptyRow.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData } from '../hooks/usePageData.js';
import { sessionState } from '../state/sessionState.js';
import { money, nfIN } from '../lib/format.js';
import { downloadCsv, toCsv } from '../lib/csv.js';
import { financialStatusClass, financialStatusLabel } from '../lib/labels.js';

export default function FinancialManagement() {
  const { toast, reportError } = useApp();
  const [data, load] = usePageData(async () => {
    const filters = { ...sessionState.financialFilters };
    const [financialData, providers, merchants] = await Promise.all([
      DataService.getFinancialData(filters),
      DataService.getProviderRecords(),
      DataService.getMerchants(),
    ]);
    return { ...financialData, providers, merchants, filters };
  });

  useEffect(() => { load().catch(reportError('Failed to load financial data')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onRangeChange = (event) => {
    sessionState.financialFilters.range = event.target.value;
    load().catch(reportError('Unable to load financial overview'));
  };
  const onFilter = (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    sessionState.financialFilters = {
      ...sessionState.financialFilters,
      status: form.elements.status.value,
      providerId: form.elements.providerId.value,
      merchantId: form.elements.merchantId.value,
      discrepanciesOnly: form.elements.discrepanciesOnly.checked,
    };
    load().catch(reportError('Unable to filter settlement records'));
  };
  const onClear = () => {
    sessionState.financialFilters = { range: sessionState.financialFilters.range, status: 'all', providerId: '', merchantId: '', discrepanciesOnly: false };
    load().catch(reportError('Unable to reset settlement filters'));
  };
  const onExport = async () => {
    try {
      const { settlements } = await DataService.getFinancialData(sessionState.financialFilters);
      const headers = ['Settlement ID', 'Date', 'Merchant', 'Provider', 'Processed volume (BDT)', 'Platform fee (BDT)', 'Provider fee (BDT)', 'Refund amount (BDT)', 'Merchant payable (BDT)', 'Expected settlement (BDT)', 'Settled amount (BDT)', 'Status', 'Discrepancy'];
      const rows = settlements.map((item) => [
        item.id, item.period, item.merchantName, item.providerName, item.processedVolume,
        item.platformFee, item.providerFee, item.refundAmount, item.payableAmount,
        item.expectedAmount, item.settledAmount, financialStatusLabel(item.status), item.discrepancyReason,
      ]);
      downloadCsv(`financial-settlements-${sessionState.financialFilters.range}-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([headers, ...rows]));
      toast(`Generated report for ${nfIN.format(settlements.length)} settlement records`);
    } catch (error) {
      console.error(error);
      toast('Unable to generate financial report');
    }
  };

  if (!data) return <Skeleton />;
  const { summary, settlements, providers, merchants, filters } = data;
  const discrepancyCount = settlements.filter((item) => item.status === 'discrepancy').length;
  const pendingCount = settlements.filter((item) => ['pending', 'processing'].includes(item.status)).length;
  const providerTotals = settlements.reduce((totals, item) => {
    const current = totals.get(item.providerId) || { name: item.providerName, volume: 0, fees: 0, settlements: 0 };
    current.volume += item.processedVolume;
    current.fees += item.providerFee;
    current.settlements += 1;
    totals.set(item.providerId, current);
    return totals;
  }, new Map());
  const providerRows = [...providerTotals.entries()].sort(([, a], [, b]) => b.fees - a.fees);

  return (
    <>
      <header className="provider-page-head financial-page-head">
        <div><p className="merchant-eyebrow">PAYMENT OPERATIONS</p><h1>Financial Management &amp; Settlement Monitoring</h1><p>Monitor payment volume, fees, merchant payables, refunds, settlement progress, and reconciliation discrepancies.</p></div>
        <div className="financial-page-actions"><span className="merchant-demo-note"><Icon name="alert" /> Live data · fees and payables from transactions</span><button type="button" className="merchant-btn merchant-btn--primary" onClick={onExport}><Icon name="file" /> Generate financial report</button></div>
      </header>
      <section className="financial-summary-panel">
        <header className="card__head"><div><h2><Icon name="bars" className="h-ico h-ico--violet" />Financial overview</h2><p className="card__sub">Totals from paid transactions and refunds in the selected period. Provider fees are estimated from each provider’s configured rate.</p></div>
          <label className="financial-period-select">Reporting period<select name="range" form="financialFilters" defaultValue={filters.range} onChange={onRangeChange}>
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
          </select></label>
        </header>
        <div className="merchant-summary financial-summary">
          <SummaryCard icon="card" color="blue" label="Total processed volume" value={money.format(summary.processedVolume)} />
          <SummaryCard icon="dollar" color="violet" label="Platform transaction fees" value={money.format(summary.platformFees)} />
          <SummaryCard icon="pulse" color="amber" label="Provider processing fees" value={money.format(summary.providerFees)} />
          <SummaryCard icon="check" color="green" label="Merchant payable amounts" value={money.format(summary.merchantPayables)} />
          <SummaryCard icon="dollar" color="red" label="Refund amounts" value={money.format(summary.refundAmount)} />
          <SummaryCard icon="clock" color="amber" label="Pending settlement value" value={money.format(summary.pendingSettlementAmount)} />
        </div>
      </section>
      <section className="card financial-settlements-panel">
        <header className="card__head"><div><h2><Icon name="clock" className="h-ico h-ico--blue" />Settlement monitoring</h2><p className="card__sub">Compare provider settlement amounts against calculated merchant payables.</p></div>
          <div className="financial-status-counts"><span>{nfIN.format(pendingCount)} pending</span><span className={discrepancyCount ? 'has-discrepancy' : ''}>{nfIN.format(discrepancyCount)} discrepancies</span></div>
        </header>
        <form id="financialFilters" className="financial-filters" onSubmit={onFilter}>
          <label>Settlement status<select name="status" defaultValue={filters.status}><option value="all">All statuses</option>{['settled', 'pending', 'processing', 'discrepancy'].map((status) => <option key={status} value={status}>{financialStatusLabel(status)}</option>)}</select></label>
          <label>Payment provider<select name="providerId" defaultValue={filters.providerId}><option value="">All providers</option>{providers.map((provider) => <option key={provider.id} value={provider.id}>{provider.name}</option>)}</select></label>
          <label>Merchant<select name="merchantId" defaultValue={filters.merchantId}><option value="">All merchants</option>{merchants.map((merchant) => <option key={merchant.id} value={merchant.id}>{merchant.name}</option>)}</select></label>
          <label className="financial-discrepancy-filter"><input type="checkbox" name="discrepanciesOnly" defaultChecked={filters.discrepanciesOnly} /> Discrepancies only</label>
          <div className="financial-filter-actions"><button type="submit" className="merchant-btn merchant-btn--primary">Apply filters</button><button type="button" className="merchant-btn" onClick={onClear}>Clear filters</button></div>
        </form>
        <div className="merchant-table-wrap financial-table-wrap"><table className="merchant-table financial-settlement-table"><thead><tr><th>Settlement</th><th>Merchant</th><th>Provider</th><th>Processed</th><th>Merchant payable</th><th>Refunds</th><th>Expected</th><th>Settled</th><th>Status</th><th>Reconciliation</th></tr></thead><tbody>
          {settlements.length
            ? settlements.map((settlement) => {
              const difference = settlement.settledAmount - settlement.expectedAmount;
              const isDiscrepancy = settlement.status === 'discrepancy';
              return (
                <tr key={settlement.id} className={isDiscrepancy ? 'financial-row--discrepancy' : ''}>
                  <td data-label="Settlement"><strong>{settlement.id}</strong><small>{settlement.period}</small></td>
                  <td data-label="Merchant">{settlement.merchantName}</td>
                  <td data-label="Provider">{settlement.providerName}</td>
                  <td data-label="Processed">{money.format(settlement.processedVolume)}</td>
                  <td data-label="Merchant payable">{money.format(settlement.payableAmount)}</td>
                  <td data-label="Refunds">{money.format(settlement.refundAmount)}</td>
                  <td data-label="Expected">{money.format(settlement.expectedAmount)}</td>
                  <td data-label="Settled">{settlement.status === 'pending' || settlement.status === 'processing' ? '—' : money.format(settlement.settledAmount)}</td>
                  <td data-label="Status"><span className={`merchant-status transaction-status--${financialStatusClass(settlement.status)}`}>{financialStatusLabel(settlement.status)}</span>{isDiscrepancy && <small className="financial-difference">{difference > 0 ? '+' : ''}{money.format(difference)}</small>}</td>
                  <td data-label="Reconciliation">{settlement.discrepancyReason
                    ? <span className="financial-discrepancy-note"><Icon name="alert" />{settlement.discrepancyReason}</span>
                    : <span className="financial-reconciled"><Icon name="check" /> No discrepancy reported</span>}</td>
                </tr>
              );
            })
            : <EmptyRow colSpan={10}>No settlement records match these filters.</EmptyRow>}
        </tbody></table></div>
        <p className="financial-table-footnote">Pending amounts are not yet reported as paid. Discrepancies require review against provider settlement statements.</p>
      </section>
      <section className="card financial-provider-fees-panel">
        <header className="card__head"><div><h2><Icon name="server" className="h-ico h-ico--violet" />Provider processing fee breakdown</h2><p className="card__sub">Provider fees by matched settlement records in the current result set.</p></div></header>
        <div className="merchant-table-wrap financial-table-wrap"><table className="merchant-table financial-provider-fees-table"><thead><tr><th>Provider</th><th>Processed volume</th><th>Provider processing fees</th><th>Settlement batches</th></tr></thead><tbody>
          {providerRows.length
            ? providerRows.map(([providerId, provider]) => (
              <tr key={providerId}>
                <td data-label="Provider">{provider.name}</td>
                <td data-label="Processed volume">{money.format(provider.volume)}</td>
                <td data-label="Processing fees">{money.format(provider.fees)}</td>
                <td data-label="Settlement batches">{nfIN.format(provider.settlements)}</td>
              </tr>
            ))
            : <EmptyRow colSpan={4}>No provider fee records match these filters.</EmptyRow>}
        </tbody></table></div>
      </section>
    </>
  );
}
