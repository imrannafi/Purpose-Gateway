/*
 * Session-scoped UI state for module pages (filters, open dialogs).
 *
 * Module pages unmount when you navigate away, but their filters and some open
 * dialogs are intentionally remembered for the rest of the session (for example,
 * returning to Refunds re-opens the refund you were reviewing). Page loaders read
 * these values at load time and include a snapshot in the data they render.
 */
export const DEFAULT_TRANSACTION_FILTERS = { id: '', merchantId: '', providerId: '', status: 'all', from: '', to: '', amountMin: '', amountMax: '', duplicatesOnly: false };

export const sessionState = {
  merchantQuery: '', merchantStatus: 'all',
  providerModalId: null,
  financialFilters: { range: '30d', status: 'all', providerId: '', merchantId: '', discrepanciesOnly: false },
  refundFilters: { status: 'all', disputeStatus: 'all', q: '' },
  refundDetailId: null,
  transactionFilters: { ...DEFAULT_TRANSACTION_FILTERS },
  riskFilters: { status: 'all', severity: 'all', type: 'all', q: '' },
  riskDetailId: null,
  reconciliationFilters: { batchId: '', exceptionType: 'all', reviewStatus: 'all', q: '' },
  systemMonitorFilters: { level: 'all', q: '' },
  adminUserFilters: { status: 'all', q: '' },
  adminUserDialogId: null,
  securityAuditFilters: { category: 'all', outcome: 'all', q: '', from: '', to: '' },
  alertFilters: { category: 'all', status: 'all', q: '' },
};
