/* Display labels and lookup tables shared across modules. */

export const RISK_TYPES = [
  ['repeated_failed_transactions', 'Repeated failed transactions', 'Repeated declines or failed retries in a short time window.'],
  ['possible_duplicate_payment', 'Possible duplicate payments', 'Matching order, amount, and payment attempts requiring settlement review.'],
  ['unusual_transaction_amount', 'Unusual transaction amounts', 'Amounts that exceed a merchant-specific baseline or configured threshold.'],
  ['unusual_transaction_frequency', 'Unusual transaction frequency', 'Attempt rates that deviate from a merchant or customer baseline.'],
  ['suspicious_merchant_activity', 'Suspicious merchant activity', 'Abrupt changes in merchant payment outcomes or activity patterns.'],
  ['unusual_login_attempts', 'Unusual login attempts', 'Repeated or anomalous authentication failures requiring account review.'],
];
export const riskTypeLabel = (type) => RISK_TYPES.find(([key]) => key === type)?.[1] || type;
export const riskSeverityLabel = (severity) => ({ critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' }[severity] || severity);
export const riskStatusLabel = (status) => ({ open: 'Open', investigating: 'Investigating', resolved: 'Resolved', dismissed: 'Dismissed' }[status] || status);

export const merchantStatusLabel = (value) => ({
  active: 'Active', suspended: 'Suspended', pending: 'Pending review', rejected: 'Rejected',
}[value] || value);
export const verificationLabel = (value) => value === 'verified' ? 'Verified' : 'Needs review';
export const integrationLabel = (value) => ({
  connected: 'Connected', attention: 'Needs attention', pending: 'Setup pending',
  disconnected: 'Disconnected', not_started: 'Not started',
}[value] || value);

export const routingMethodMeta = {
  any: { label: 'Any payment method', type: '' },
};

/** Rebuilds the routing method list from the live provider catalogue (called by the data service). */
export function registerRoutingProviders(providers) {
  Object.keys(routingMethodMeta).forEach((key) => { if (key !== 'any') delete routingMethodMeta[key]; });
  providers.filter((provider) => provider.isEnabled).forEach((provider) => {
    routingMethodMeta[provider.code] = { label: provider.name, type: provider.type };
  });
}

export const PROVIDER_TYPE_GROUPS = [
  { type: 'mfs', title: 'Mobile financial services' },
  { type: 'card', title: 'Card networks' },
  { type: 'wallet', title: 'Digital wallets' },
  { type: 'bank', title: 'Bank transfers' },
  { type: 'group', title: 'Group payments' },
];

export const financialStatusLabel = (status) => ({
  settled: 'Settled', pending: 'Pending', processing: 'Processing', discrepancy: 'Discrepancy',
}[status] || status);
export const financialStatusClass = (status) => ({
  settled: 'active', pending: 'pending', processing: 'processing', discrepancy: 'rejected',
}[status] || 'pending');

export const refundStatusLabel = (status) => ({
  requested: 'Needs review', approved: 'Approved', processing: 'Processing',
  failed: 'Failed', completed: 'Completed', rejected: 'Rejected',
}[status] || status);
export const refundStatusClass = (status) => ({
  requested: 'pending', approved: 'processing', processing: 'processing',
  failed: 'rejected', completed: 'active', rejected: 'refunded',
}[status] || 'pending');
export const disputeStatusLabel = (status) => ({
  none: 'No dispute', open: 'Open', under_review: 'Under review', resolved: 'Resolved',
}[status] || status);

export const reconciliationExceptionLabel = (type) => ({
  matched: 'Matched', missing_internal: 'Missing internal transaction',
  missing_provider: 'Missing provider record', amount_mismatch: 'Amount mismatch',
  duplicate: 'Duplicate provider record',
}[type] || type);
export const reconciliationStatusLabel = (status) => ({
  review_required: 'Review required', reconciled: 'Reconciled', processing: 'Processing',
}[status] || status);

export const adminUserStatusLabel = (admin) => admin.invitationStatus === 'pending'
  ? 'Invitation pending' : admin.status === 'active' ? 'Active' : 'Deactivated';

export function defaultAdminPermissions(role) {
  const rolePermissions = {
    'Super Admin': ['manage_admins', 'manage_merchants', 'manage_providers', 'view_transactions', 'manage_refunds', 'manage_finance', 'manage_risk', 'view_audit_logs'],
    'Operations Admin': ['manage_merchants', 'manage_providers', 'view_transactions', 'manage_risk', 'view_audit_logs'],
    'Finance Admin': ['view_transactions', 'manage_refunds', 'manage_finance', 'view_audit_logs'],
    'Support Admin': ['view_transactions', 'manage_refunds', 'manage_risk'],
    'Read-only Analyst': ['view_transactions', 'view_audit_logs'],
  };
  return rolePermissions[role] || [];
}

export function validIPv4Range(value) {
  const [address, prefix] = value.split('/');
  const octets = address.split('.');
  return octets.length === 4
    && octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255)
    && (prefix === undefined || (/^\d{1,2}$/.test(prefix) && Number(prefix) <= 32));
}

export const auditCategoryLabel = (category) => ({
  authentication: 'Authentication', merchant: 'Merchant', provider: 'Provider',
  routing: 'Routing', refund: 'Refund', reconciliation: 'Reconciliation',
  admin: 'Admin access', security: 'Security',
}[category] || category);

export const healthStatusLabel = (status) => ({
  green: 'Healthy', yellow: 'Degraded', red: 'Critical',
}[status] || status);

export const providerTypeLabel = (type) => ({ mfs: 'Mobile financial service', card: 'Card network', wallet: 'Digital wallet', bank: 'Bank transfer', group: 'Group payment' }[type] || type);
export const providerStatusLabel = (status) => ({ online: 'Available', degraded: 'Degraded', offline: 'Unavailable', unknown: 'Not monitored' }[status] || status);
export const providerStatusClass = (status) => ({ online: 'online', degraded: 'degraded', offline: 'offline', unknown: 'unknown' }[status] || 'unknown');

export const transactionStatusLabel = (status) => ({
  successful: 'Successful', failed: 'Failed', pending: 'Pending', processing: 'Processing', refunded: 'Refunded',
}[status] || status);
export const transactionStatusClass = (status) => ({
  successful: 'active', failed: 'rejected', pending: 'pending', processing: 'processing', refunded: 'refunded',
}[status] || 'pending');

export function identifyDuplicateAttempts(transactions) {
  const keyFor = (transaction) => transaction.duplicateGroup
    || `${transaction.merchantId}|${transaction.reference}|${transaction.amount}`;
  const attempts = transactions.reduce((groups, transaction) => {
    const key = keyFor(transaction);
    groups[key] = (groups[key] || 0) + 1;
    return groups;
  }, {});
  return transactions.map((transaction) => ({
    ...transaction,
    duplicateDetected: attempts[keyFor(transaction)] > 1,
    duplicateAttempts: attempts[keyFor(transaction)],
  }));
}

export const PAGE_TITLES = {
  providers: 'Payment Provider Management', routing: 'Smart Routing', finance: 'Financial Management & Settlement Monitoring', reconciliation: 'Reconciliation Management', refunds: 'Refund & Dispute Management', merchants: 'Merchant Management', risk: 'Risk & Fraud Monitoring',
  transactions: 'Global Transaction Monitoring', approvals: 'Pending Approvals', 'admin-users': 'Admin User & Role Management',
  audit: 'Audit Logs & Security Center', alerts: 'Notification & Alert Management', profile: 'My Admin Profile', settings: 'Settings', monitor: 'System Monitor', activity: 'Recent Activity',
};
export const PAGE_DESCRIPTIONS = {
  providers: 'Configure providers, routing, API credentials, transaction limits, and integration health.',
  merchants: 'Review merchant accounts and manage merchant onboarding.',
  routing: 'Configure provider priorities, payment method and amount rules, failover, and review routing performance.',
  finance: 'Monitor processed volume, fees, merchant payables, refunds, settlements, and reconciliation discrepancies.',
  reconciliation: 'Import provider transaction statements, compare records against the internal ledger, and resolve exceptions.',
  refunds: 'Review refund requests and reasons, monitor processing, investigate customer disputes, and maintain refund audit history.',
  risk: 'Monitor suspicious payment and login signals, investigate flagged activity, and record risk review outcomes.',
  transactions: 'Search, filter, and investigate platform transaction activity.',
  monitor: 'Review API availability, provider health, delivery pipelines, infrastructure, and sanitized operational logs.',
  'admin-users': 'Create admin accounts, assign least-privilege roles and permissions, configure access restrictions, and review sign-in security.',
  audit: 'Review administrative and authentication events, including prior and updated configuration values.',
  alerts: 'Configure alert categories, delivery preferences, and thresholds, then review recent notifications.',
  profile: 'Update your administrator profile information and profile picture.',
  settings: 'Manage dashboard display preferences and review important administrator security controls.',
  approvals: 'Review merchant and payment-provider items awaiting approval.',
};

export const RANGE_LABELS = { '7d': 'Last 7 Days', '30d': 'Last 30 Days', '90d': 'Last 90 Days' };
export const CHART_LABELS = { week: 'This Week', month: 'This Month', quarter: 'This Quarter' };
export const rangeToPeriod = (range) => range === '7d' ? 'week' : range === '90d' ? 'quarter' : 'month';
export const periodToRange = (period) => period === 'week' ? '7d' : period === 'quarter' ? '90d' : '30d';
