/* =========================================================
   Purpose Gateway — Admin data service (live, Supabase)
   ---------------------------------------------------------
   The ONLY module the admin UI reads data from. Every method is
   async and returns plain objects in the DTO shapes the pages
   were built against. Data comes from the shared Supabase
   database used by the Checkout, Merchant and Developer
   dashboards; row-level security limits it to active platform
   admins (public.admin_users).

   Money: the database stores minor units (poisha); the admin UI
   shows whole BDT, so values are divided by 100 on the way out
   and multiplied by 100 on the way in.

   Admin-only configuration with no dedicated table (merchant
   limits, admin access restrictions, alert preferences,
   reconciliation batches) is kept in public.system_settings.
   ========================================================= */
import { supabase } from './supabase.js';
import { registerRoutingProviders } from '../lib/labels.js';

/* ---------- small helpers ---------- */

const DAY = 86400000;
const DHAKA_OFFSET = 6 * 3600000;
const PAID = ['succeeded', 'authorized', 'refunded', 'partially_refunded'];
const FAILED = ['failed', 'cancelled', 'chargeback'];
const OPEN = ['initiated', 'pending', 'requires_action', 'processing'];
const UI_TO_DB_STATUS = {
  successful: ['succeeded', 'authorized'],
  failed: ['failed', 'cancelled', 'chargeback'],
  pending: ['initiated', 'pending', 'requires_action'],
  processing: ['processing'],
  refunded: ['refunded', 'partially_refunded'],
};
const METHOD_TYPE = { mobile_banking: 'mfs', card: 'card', wallet: 'wallet', bank_transfer: 'bank', group: 'group' };
const TYPE_METHOD = { mfs: 'mobile_banking', card: 'card', wallet: 'wallet', bank: 'bank_transfer', group: 'group' };
const PALETTE = ['#4f46e5', '#e2136e', '#f26522', '#8c3494', '#2563eb', '#1a1f71', '#f59e0b', '#10b981', '#0ea5e9', '#ef4444', '#64748b'];

const major = (minor) => Math.round(Number(minor) || 0) / 100;
const toMinor = (value) => Math.round(Number(value) * 100);
const round1 = (value) => Math.round(value * 10) / 10;
const pct = (part, whole) => (whole ? round1((part / whole) * 100) : 0);
const isoDaysAgo = (days) => new Date(Date.now() - days * DAY).toISOString();
const dayKey = (value) => new Date(new Date(value).getTime() + DHAKA_OFFSET).toISOString().slice(0, 10);
const dayStartIso = (key) => new Date(Date.parse(`${key}T00:00:00Z`) - DHAKA_OFFSET).toISOString();
const rangeDays = (range) => ({ '7d': 7, '30d': 30, '90d': 90 }[range] || 30);
const clean = (value) => String(value ?? '').trim();
const like = (value) => `%${clean(value).replace(/[%_,()]/g, ' ')}%`;
const nowIso = () => new Date().toISOString();

export function uiTxStatus(status) {
  if (status === 'succeeded' || status === 'authorized') return 'successful';
  if (status === 'refunded' || status === 'partially_refunded') return 'refunded';
  if (FAILED.includes(status)) return 'failed';
  if (status === 'processing') return 'processing';
  return 'pending';
}

function maskPhone(value) {
  const raw = clean(value);
  if (!raw) return '';
  if (raw.includes('*') || raw.includes('•')) return raw;
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 6) return raw;
  return `${raw.startsWith('+') ? '+' : ''}${digits.slice(0, 5)}•• ••• ${digits.slice(-3)}`;
}
const maskIp = (ip) => (ip ? String(ip).replace(/(\.\d{1,3})$/, '.**') : '—');

function deviceLabel(userAgent = navigator.userAgent) {
  const ua = String(userAgent || '');
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Unknown OS';
  return `${browser} · ${os}`;
}

function fail(error, fallback = 'Request failed') {
  if (!error) return new Error(fallback);
  const message = error.message || fallback;
  if (error.code === '42501' || /permission denied|row-level security/i.test(message)) {
    return new Error('Your admin account is not allowed to perform this action');
  }
  return new Error(message);
}

async function rows(query) {
  const { data, error } = await query;
  if (error) throw fail(error);
  return data || [];
}
async function one(query) {
  const { data, error } = await query;
  if (error) throw fail(error);
  return data;
}
async function count(query) {
  const { count: total, error } = await query;
  if (error) throw fail(error);
  return total || 0;
}
/** Page through a query (PostgREST returns at most 1,000 rows per request). */
async function fetchAll(build, { pageSize = 1000, max = 50000 } = {}) {
  const out = [];
  for (let from = 0; from < max; from += pageSize) {
    const data = await rows(build().range(from, from + pageSize - 1));
    out.push(...data);
    if (data.length < pageSize) break;
  }
  return out;
}

/* ---------- short-lived cache (pages often request the same lists together) ---------- */
const cache = new Map();
function cached(key, ttlMs, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.promise;
  const promise = loader().catch((error) => { cache.delete(key); throw error; });
  cache.set(key, { at: Date.now(), promise });
  return promise;
}
export function invalidate(...prefixes) {
  [...cache.keys()].forEach((key) => {
    if (!prefixes.length || prefixes.some((prefix) => key.startsWith(prefix))) cache.delete(key);
  });
}

/* ---------- signed-in admin ---------- */
let contextPromise = null;

export class AdminAccessError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** Resolves the signed-in admin (profile + role). Throws AdminAccessError otherwise. */
export function adminContext() {
  if (!contextPromise) {
    contextPromise = (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new AdminAccessError('signed_out', 'Sign in to continue');
      const row = await one(supabase.from('admin_users')
        .select('profile_id,status,locked_until,deleted_at,created_at,roles(id,name,display_name),profiles(full_name,email,phone,avatar_url,job_title,last_login_at)')
        .eq('profile_id', session.user.id).maybeSingle());
      if (!row || row.deleted_at || row.status !== 'active' || (row.locked_until && new Date(row.locked_until) > new Date())) {
        throw new AdminAccessError('not_admin', 'This account is not an active platform administrator');
      }
      return {
        session,
        userId: session.user.id,
        email: row.profiles?.email || session.user.email,
        name: row.profiles?.full_name || session.user.email,
        roleName: row.roles?.name || '',
        roleLabel: row.roles?.display_name || 'Admin',
        row,
      };
    })().catch((error) => { contextPromise = null; throw error; });
  }
  return contextPromise;
}
export function resetAdminContext() { contextPromise = null; invalidate(); }

/* ---------- system_settings key/value helpers ---------- */
async function getSetting(key, fallback = null) {
  const row = await one(supabase.from('system_settings').select('value').eq('key', key).maybeSingle());
  return row ? row.value : fallback;
}
async function getSettingsByPrefix(prefix) {
  const data = await rows(supabase.from('system_settings').select('key,value,updated_at').like('key', `${prefix}%`));
  return data;
}
async function putSetting(key, value, description) {
  const ctx = await adminContext();
  await one(supabase.from('system_settings').upsert({ key, value, description, updated_by: ctx.userId, updated_at: nowIso() }));
}

/* ---------- audit trail (append-only public.audit_logs) ---------- */
const SECRET_FIELD = /password|secret|token|authorization|credential.*value|private.?key|recovery.?code/i;

function diffChanges(before, after, fields = Object.keys(after || {})) {
  return fields
    .filter((field) => JSON.stringify(before?.[field] ?? null) !== JSON.stringify(after?.[field] ?? null))
    .map((field) => ({ field, previousValue: before?.[field] ?? null, updatedValue: after?.[field] ?? null }));
}

async function recordAudit({ action, label, category, entityType, entityId, target, changes = [], merchantId = null, outcome = 'success', note, extra = {} }) {
  try {
    const ctx = await adminContext();
    const safeChanges = changes.filter((change) => !SECRET_FIELD.test(change.field || ''));
    await one(supabase.from('audit_logs').insert({
      merchant_id: merchantId,
      actor_type: 'admin',
      actor_profile_id: ctx.userId,
      actor_name: ctx.name,
      action,
      action_label: label,
      entity_type: entityType,
      entity_id: entityId == null ? null : String(entityId),
      changes: safeChanges,
      metadata: { category, outcome, target, note: note || undefined, source: 'admin-dashboard', ...extra },
      user_agent: navigator.userAgent.slice(0, 400),
    }));
    invalidate('audit');
  } catch (error) {
    console.error('Unable to write audit log', error);
  }
}

function auditCategory(row) {
  if (row.metadata?.category) return row.metadata.category;
  const action = String(row.action || '');
  if (action.startsWith('auth.')) return 'authentication';
  const head = action.split('.')[0];
  if (['merchant', 'provider', 'routing', 'refund', 'reconciliation', 'admin'].includes(head)) return head;
  if (['api_key', 'webhook', 'webhook_endpoint', 'webhook_secret', 'risk'].includes(head)) return 'security';
  if (row.entity_type === 'merchant') return 'merchant';
  if (row.entity_type === 'refund') return 'refund';
  return 'security';
}

function auditChangeList(changes) {
  if (Array.isArray(changes)) return changes.map((change) => ({ field: String(change.field || 'value'), previousValue: change.previousValue ?? null, updatedValue: change.updatedValue ?? null }));
  if (changes && typeof changes === 'object' && (changes.before || changes.after)) {
    const before = changes.before || {};
    const after = changes.after || {};
    return diffChanges(before, after, [...new Set([...Object.keys(before), ...Object.keys(after)])]);
  }
  return [];
}

function mapAudit(row) {
  return {
    id: String(row.id),
    createdAt: row.created_at,
    eventType: row.action,
    category: auditCategory(row),
    action: row.action_label || row.action,
    actorName: row.actor_name || (row.actor_type === 'system' ? 'System' : row.actor_type === 'api_key' ? 'API key' : 'Unknown'),
    actorId: row.actor_profile_id || row.actor_api_key_id || row.actor_type,
    ipAddress: maskIp(row.ip_address),
    outcome: row.metadata?.outcome || 'success',
    target: row.metadata?.target || [row.entity_type, row.entity_id].filter(Boolean).join(' · ') || 'Platform',
    changes: auditChangeList(row.changes),
    note: row.metadata?.note || '',
    entityType: row.entity_type,
    entityId: row.entity_id,
    metadata: row.metadata || {},
  };
}

const AUDIT_SELECT = 'id,created_at,action,action_label,actor_type,actor_name,actor_profile_id,actor_api_key_id,entity_type,entity_id,changes,metadata,ip_address';

/* ---------- reference data ---------- */
const PROVIDER_SELECT = 'id,code,name,brand_color,fee_percent,fee_fixed_minor,min_amount_minor,max_amount_minor,is_active,sort_order,config,health_status,uptime_30d,success_rate_24h,avg_latency_ms,last_health_check_at,integration_status,payment_method_id,payment_methods(code,name),created_at';

function providerRows() {
  return cached('providers:rows', 15000, () => rows(supabase.from('payment_providers').select(PROVIDER_SELECT).order('sort_order').order('id')));
}
function paymentMethods() {
  return cached('ref:methods', 300000, () => rows(supabase.from('payment_methods').select('id,code,name').order('sort_order')));
}
async function providerMap() {
  const list = await providerRows();
  return new Map(list.map((provider) => [provider.id, provider]));
}
function merchantRows() {
  return cached('merchants:rows', 10000, () => fetchAll(() => supabase.from('merchants')
    .select('id,merchant_code,business_name,industry,contact_name,email,phone,trade_license_no,kyc_status,status,mode,approved_at,suspended_reason,created_at,merchant_members(role,status,profiles!merchant_members_profile_id_fkey(full_name,email))')
    .is('deleted_at', null).order('created_at', { ascending: false })));
}
async function merchantNames() {
  const list = await merchantRows();
  return new Map(list.map((merchant) => [merchant.id, merchant.business_name]));
}

/** Lightweight transaction rows for analytics over the last `days` days. */
const TX_LITE = 'id,public_id,merchant_id,provider_id,payment_method_id,status,amount_minor,fee_minor,refunded_minor,currency,created_at,paid_at,merchant_order_ref,provider_reference,customer_id,payer_account_masked,settlement_id';
function txWindow(days) {
  return cached(`tx:window:${days}`, 15000, () => fetchAll(() => supabase.from('transactions')
    .select(TX_LITE).gte('created_at', isoDaysAgo(days)).order('created_at', { ascending: false })));
}
function txAllLite() {
  return cached('tx:all', 20000, () => fetchAll(() => supabase.from('transactions')
    .select('merchant_id,provider_id,status,amount_minor,created_at').order('created_at', { ascending: false })));
}

/* ---------- providers ---------- */
function providerStats(txs) {
  const stats = new Map();
  txs.forEach((tx) => {
    if (!tx.provider_id) return;
    const s = stats.get(tx.provider_id) || { count: 0, paid: 0, failed: 0, volume: 0 };
    s.count += 1;
    if (PAID.includes(tx.status)) { s.paid += 1; s.volume += Number(tx.amount_minor) || 0; }
    if (FAILED.includes(tx.status)) s.failed += 1;
    stats.set(tx.provider_id, s);
  });
  return stats;
}

function providerHealth(provider, stat) {
  if (provider.health_status && provider.last_health_check_at) {
    return { online: 'online', degraded: 'degraded', down: 'offline', maintenance: 'degraded' }[provider.health_status] || 'unknown';
  }
  const decided = stat ? stat.paid + stat.failed : 0;
  if (decided < 3) return 'unknown';
  const rate = stat.paid / decided;
  return rate >= 0.9 ? 'online' : rate >= 0.7 ? 'degraded' : 'offline';
}

function mapProvider(provider, stat, logs = []) {
  const config = provider.config || {};
  const decided = stat ? stat.paid + stat.failed : 0;
  const successRate = decided ? pct(stat.paid, decided) : (provider.success_rate_24h != null ? Number(provider.success_rate_24h) : null);
  return {
    id: String(provider.id),
    code: provider.code,
    name: provider.name,
    type: METHOD_TYPE[provider.payment_methods?.code] || 'wallet',
    methodCode: provider.payment_methods?.code || '',
    status: providerHealth(provider, stat),
    isEnabled: Boolean(provider.is_active),
    integrationStatus: provider.integration_status || 'pending',
    uptime: provider.uptime_30d != null ? Number(provider.uptime_30d) : null,
    successRate,
    failureRate: successRate == null ? null : round1(100 - successRate),
    avgLatencyMs: provider.avg_latency_ms != null ? Number(provider.avg_latency_ms) : null,
    transactionCount: stat?.count || 0,
    transactionVolume: major(stat?.volume || 0),
    credentialsConfigured: provider.integration_status === 'available',
    apiBaseUrl: config.api_base_url || '',
    transactionLimit: provider.max_amount_minor != null ? major(provider.max_amount_minor) : null,
    minimumAmount: provider.min_amount_minor != null ? major(provider.min_amount_minor) : null,
    dailyLimit: config.daily_limit_minor != null ? major(config.daily_limit_minor) : null,
    priority: config.routing_priority === 'primary' ? 'primary' : 'fallback',
    fallbackProviderId: config.fallback_provider_id ? String(config.fallback_provider_id) : '',
    feePercent: Number(provider.fee_percent) || 0,
    feeFixed: major(provider.fee_fixed_minor),
    brandColor: provider.brand_color || '',
    lastHealthCheckAt: provider.last_health_check_at,
    logs,
  };
}

async function providerLogs() {
  return cached('providers:logs', 15000, async () => {
    const [audits, attempts] = await Promise.all([
      rows(supabase.from('audit_logs').select(AUDIT_SELECT).eq('entity_type', 'provider').order('created_at', { ascending: false }).limit(200)),
      rows(supabase.from('payment_attempts').select('provider_id,status,failure_message,created_at,verified_at')
        .in('status', ['failed', 'error', 'succeeded']).gte('created_at', isoDaysAgo(7)).order('created_at', { ascending: false }).limit(300)),
    ]);
    const byProvider = new Map();
    const push = (id, log) => {
      const key = String(id);
      if (!byProvider.has(key)) byProvider.set(key, []);
      byProvider.get(key).push(log);
    };
    audits.forEach((row) => push(row.entity_id, { at: row.created_at, level: 'info', message: row.action_label || row.action }));
    attempts.forEach((attempt) => {
      if (!attempt.provider_id) return;
      if (attempt.status === 'succeeded') {
        const ms = attempt.verified_at ? new Date(attempt.verified_at) - new Date(attempt.created_at) : null;
        push(attempt.provider_id, { at: attempt.verified_at || attempt.created_at, level: 'success', message: `Payment verified${ms != null && ms >= 0 ? ` · ${Math.round(ms / 1000)} s end-to-end` : ''}` });
      } else {
        push(attempt.provider_id, { at: attempt.created_at, level: attempt.status === 'error' ? 'error' : 'warning', message: `Payment attempt ${attempt.status}${attempt.failure_message ? ` · ${attempt.failure_message}` : ''}` });
      }
    });
    byProvider.forEach((list) => list.sort((a, b) => new Date(b.at) - new Date(a.at)));
    return byProvider;
  });
}

async function providerRecords() {
  const [list, txs, logs] = await Promise.all([providerRows(), txWindow(30), providerLogs()]);
  const stats = providerStats(txs);
  const records = list.map((provider) => mapProvider(provider, stats.get(provider.id), (logs.get(String(provider.id)) || []).slice(0, 20)));
  registerRoutingProviders(records);
  return records;
}

async function updateProviderConfig(id, patch, extra = {}) {
  const current = (await providerRows()).find((provider) => provider.id === Number(id));
  if (!current) throw new Error(`Provider not found: ${id}`);
  const config = { ...(current.config || {}), ...patch };
  Object.keys(config).forEach((key) => { if (config[key] === null || config[key] === '') delete config[key]; });
  await one(supabase.from('payment_providers').update({ config, ...extra }).eq('id', Number(id)));
}

async function applyPriorityRoutes(routes) {
  const records = await providerRecords();
  for (const route of routes) {
    const group = records.filter((provider) => provider.type === route.type);
    for (const provider of group) {
      const isPrimary = provider.id === String(route.primaryProviderId);
      const wantFallback = isPrimary ? (route.fallbackProviderId ? Number(route.fallbackProviderId) : null) : null;
      if (provider.priority === (isPrimary ? 'primary' : 'fallback') && String(provider.fallbackProviderId || '') === String(wantFallback || '')) continue;
      await updateProviderConfig(provider.id, { routing_priority: isPrimary ? 'primary' : 'fallback', fallback_provider_id: wantFallback });
    }
  }
  invalidate('providers');
  return records;
}

/* ---------- merchants ---------- */
const MERCHANT_PERMISSION_DEFAULTS = ['view_transactions', 'accept_payments', 'issue_refunds', 'manage_webhooks'];

function merchantUiStatus(status) {
  return status === 'closed' ? 'rejected' : status;
}

async function merchantContextData() {
  return cached('merchants:context', 15000, async () => {
    const [policies, keys, txs, failedHooks] = await Promise.all([
      getSettingsByPrefix('merchant_policy.'),
      rows(supabase.from('api_keys').select('merchant_id').eq('status', 'active')),
      txAllLite(),
      rows(supabase.from('webhook_deliveries').select('merchant_id').in('status', ['failed', 'abandoned']).gte('created_at', isoDaysAgo(1)).limit(1000)),
    ]);
    const policy = new Map(policies.map((row) => [row.key.slice('merchant_policy.'.length), row.value || {}]));
    const keyed = new Set(keys.map((row) => row.merchant_id));
    const failing = new Set(failedHooks.map((row) => row.merchant_id).filter(Boolean));
    const perf = new Map();
    txs.forEach((tx) => {
      const p = perf.get(tx.merchant_id) || { transactions: 0, paid: 0, failed: 0, volume: 0 };
      p.transactions += 1;
      if (PAID.includes(tx.status)) { p.paid += 1; p.volume += Number(tx.amount_minor) || 0; }
      if (FAILED.includes(tx.status)) p.failed += 1;
      perf.set(tx.merchant_id, p);
    });
    return { policy, keyed, failing, perf };
  });
}

function mapMerchant(row, ctx) {
  const owner = (row.merchant_members || []).find((member) => member.role === 'owner' && member.status === 'active')
    || (row.merchant_members || [])[0];
  const policy = ctx.policy.get(row.id) || {};
  const perf = ctx.perf.get(row.id) || { transactions: 0, paid: 0, failed: 0, volume: 0 };
  const status = merchantUiStatus(row.status);
  const integrationStatus = status === 'suspended' || status === 'rejected' ? 'disconnected'
    : ctx.failing.has(row.id) ? 'attention'
      : perf.transactions > 0 ? 'connected'
        : ctx.keyed.has(row.id) ? 'pending' : 'not_started';
  return {
    id: row.id,
    code: row.merchant_code,
    name: row.business_name,
    category: row.industry || 'Not specified',
    owner: owner?.profiles?.full_name || row.contact_name || owner?.profiles?.email || '—',
    email: row.email,
    phone: row.phone || '—',
    businessId: row.trade_license_no || row.merchant_code,
    joinedAt: dayKey(row.created_at),
    status,
    applicationStatus: row.status === 'closed' ? 'rejected' : row.status === 'pending' && !row.approved_at ? 'pending' : 'approved',
    verificationStatus: row.kyc_status === 'verified' ? 'verified' : 'pending',
    kycStatus: row.kyc_status,
    mode: row.mode,
    integrationStatus,
    transactionLimit: policy.transactionLimit ?? '',
    dailyLimit: policy.dailyLimit ?? '',
    permissions: Array.isArray(policy.permissions) ? policy.permissions : MERCHANT_PERMISSION_DEFAULTS,
    performance: { transactions: perf.transactions, volume: major(perf.volume), successRate: pct(perf.paid, perf.paid + perf.failed) },
    transactions: [],
  };
}

async function merchantRecords() {
  const [list, ctx] = await Promise.all([merchantRows(), merchantContextData()]);
  return list.map((row) => mapMerchant(row, ctx));
}

/* ---------- transactions ---------- */
const TX_SELECT = 'id,public_id,merchant_id,provider_id,status,amount_minor,fee_minor,refunded_minor,currency,environment,created_at,paid_at,failed_at,merchant_order_ref,provider_reference,failure_code,failure_message,payer_account_masked,card_brand,card_last4,description,merchants(business_name),payment_providers(code,name),payment_methods(code,name),customers(full_name,phone,email)';

function mapTransaction(tx) {
  const providerName = tx.payment_providers?.name || '';
  return {
    id: tx.public_id,
    uuid: tx.id,
    merchantId: tx.merchant_id,
    merchantName: tx.merchants?.business_name || '—',
    providerId: tx.provider_id ? String(tx.provider_id) : '',
    providerCode: tx.payment_providers?.code || '',
    providerName: providerName || 'Not selected',
    amount: major(tx.amount_minor),
    fee: major(tx.fee_minor),
    refundedAmount: major(tx.refunded_minor),
    currency: tx.currency || 'BDT',
    status: uiTxStatus(tx.status),
    dbStatus: tx.status,
    environment: tx.environment,
    paymentMethod: providerName || tx.payment_methods?.name || 'Not selected',
    createdAt: tx.created_at,
    reference: tx.merchant_order_ref || '—',
    customer: tx.customers?.full_name || tx.customers?.email || '—',
    customerPhone: maskPhone(tx.customers?.phone) || tx.payer_account_masked || '—',
    duplicateGroup: '',
    failureReason: tx.failure_message || (tx.status === 'cancelled' ? 'Payment cancelled' : ''),
    providerReference: tx.provider_reference || '',
  };
}

const EVENT_NOTES = {
  'payment.created': 'Payment request received',
  'payment.succeeded': 'Provider confirmed payment',
  'payment.attempt_failed': 'Payment attempt failed',
  'payment.cancelled': 'Payment cancelled',
  'payment.expired': 'Payment session expired',
  'refund.succeeded': 'Refund completed',
  'refund.failed': 'Refund failed',
};

/* ---------- refunds ---------- */
const REFUND_REASON = { requested_by_customer: 'Requested by customer', duplicate: 'Duplicate payment', fraudulent: 'Fraudulent payment', other: 'Other' };
const REFUND_SELECT = 'id,public_id,merchant_id,transaction_id,environment,amount_minor,currency,reason,note,status,provider_reference,failure_message,requested_by,processed_at,created_at,updated_at,merchants(business_name),transactions(public_id,provider_id,amount_minor,refunded_minor,status,payment_providers(name),customers(full_name,email))';

function refundAuditByEntity(audits) {
  const map = new Map();
  audits.forEach((row) => {
    const key = String(row.entity_id);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  });
  map.forEach((list) => list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at)));
  return map;
}

function mapRefund(refund, audits = []) {
  const decisions = audits.filter((row) => row.action === 'refund.decision.approve' || row.action === 'refund.decision.reject');
  const lastDecision = decisions[decisions.length - 1];
  let status = { pending: 'requested', processing: 'processing', succeeded: 'completed', failed: 'failed', cancelled: 'rejected', rejected: 'rejected' }[refund.status] || 'requested';
  if (status === 'requested' && lastDecision?.action === 'refund.decision.approve') status = 'approved';
  const disputeRows = audits.filter((row) => String(row.action).startsWith('refund.dispute.'));
  const lastDispute = disputeRows[disputeRows.length - 1];
  const history = [{ at: refund.created_at, actor: refund.requested_by ? 'Merchant' : 'System', action: 'Refund requested', note: refund.note || REFUND_REASON[refund.reason] || 'Refund requested' }];
  audits.forEach((row) => history.push({ at: row.created_at, actor: row.actor_name || 'Admin', action: row.action_label || row.action, note: row.metadata?.note || '' }));
  if (refund.processed_at && !audits.some((row) => row.action === 'refund.decision.complete')) {
    history.push({ at: refund.processed_at, actor: 'System', action: refund.status === 'failed' ? 'Refund failed' : 'Refund completed', note: refund.failure_message || (refund.provider_reference ? `Provider reference ${refund.provider_reference}` : 'Provider confirmed refund') });
  }
  history.sort((a, b) => new Date(a.at) - new Date(b.at));
  return {
    id: refund.public_id,
    uuid: refund.id,
    transactionId: refund.transactions?.public_id || '—',
    transactionUuid: refund.transaction_id,
    merchantId: refund.merchant_id,
    merchantName: refund.merchants?.business_name || '—',
    providerName: refund.transactions?.payment_providers?.name || '—',
    customer: refund.transactions?.customers?.full_name || refund.transactions?.customers?.email || '—',
    amount: major(refund.amount_minor),
    currency: refund.currency || 'BDT',
    reason: refund.note ? `${REFUND_REASON[refund.reason] || 'Refund'} · ${refund.note}` : (REFUND_REASON[refund.reason] || 'Refund'),
    status,
    dbStatus: refund.status,
    requestedAt: refund.created_at,
    dispute: lastDispute
      ? { status: lastDispute.action.slice('refund.dispute.'.length), reason: lastDispute.metadata?.note || '' }
      : { status: 'none', reason: '' },
    notes: audits.filter((row) => row.action === 'refund.investigation.note_added').map((row) => ({ at: row.created_at, actor: row.actor_name || 'Admin', text: row.metadata?.note || '' })),
    history,
  };
}

async function refundRecords() {
  return cached('refunds:list', 8000, async () => {
    const [list, audits] = await Promise.all([
      fetchAll(() => supabase.from('refunds').select(REFUND_SELECT).order('created_at', { ascending: false }), { max: 5000 }),
      fetchAll(() => supabase.from('audit_logs').select(AUDIT_SELECT).eq('entity_type', 'refund').order('created_at', { ascending: false }), { max: 5000 }),
    ]);
    const byEntity = refundAuditByEntity(audits);
    return list.map((refund) => mapRefund(refund, byEntity.get(refund.id) || []));
  });
}

async function refundByPublicId(id) {
  const row = await one(supabase.from('refunds').select(REFUND_SELECT).eq('public_id', id).maybeSingle());
  if (!row) throw new Error(`Refund not found: ${id}`);
  return row;
}

async function reloadRefund(id) {
  invalidate('refunds');
  const row = await refundByPublicId(id);
  const audits = await rows(supabase.from('audit_logs').select(AUDIT_SELECT).eq('entity_type', 'refund').eq('entity_id', row.id).order('created_at'));
  return mapRefund(row, audits);
}

async function syncTransactionRefundTotals(transactionId) {
  const [tx, refunds] = await Promise.all([
    one(supabase.from('transactions').select('id,amount_minor,status').eq('id', transactionId).maybeSingle()),
    rows(supabase.from('refunds').select('amount_minor').eq('transaction_id', transactionId).eq('status', 'succeeded')),
  ]);
  if (!tx) return;
  const total = refunds.reduce((sum, refund) => sum + Number(refund.amount_minor), 0);
  if (!['succeeded', 'partially_refunded', 'refunded'].includes(tx.status)) return;
  const status = total <= 0 ? 'succeeded' : total >= Number(tx.amount_minor) ? 'refunded' : 'partially_refunded';
  await one(supabase.from('transactions').update({ refunded_minor: Math.min(total, Number(tx.amount_minor)), status }).eq('id', tx.id));
}

/* ---------- risk ---------- */
const RISK_TYPE_FROM_DB = {
  multiple_failures: 'repeated_failed_transactions',
  suspicious_transaction: 'unusual_transaction_amount',
  velocity_breach: 'unusual_transaction_frequency',
  unusual_activity: 'suspicious_merchant_activity',
  blacklist_hit: 'suspicious_merchant_activity',
  chargeback_risk: 'possible_duplicate_payment',
  geo_mismatch: 'unusual_login_attempts',
};
const RISK_TITLES = {
  repeated_failed_transactions: 'Repeated failed transactions',
  possible_duplicate_payment: 'Possible duplicate payment',
  unusual_transaction_amount: 'Unusual transaction amount',
  unusual_transaction_frequency: 'Unusual transaction frequency',
  suspicious_merchant_activity: 'Suspicious merchant activity',
  unusual_login_attempts: 'Unusual login attempts',
};
const RISK_RECOMMENDATION = {
  repeated_failed_transactions: 'Review the failed attempts and confirm whether retries are expected before contacting the merchant.',
  possible_duplicate_payment: 'Check provider settlement records and the transaction lifecycle before deciding whether a customer was charged twice.',
  unusual_transaction_amount: 'Verify the order and compare it against the merchant’s transaction and settlement history.',
  unusual_transaction_frequency: 'Review the linked activity and contact the merchant if this pattern is not expected.',
  suspicious_merchant_activity: 'Review the merchant profile, recent transactions and integration status before taking account action.',
  unusual_login_attempts: 'Verify the account owner through the approved support process and review authentication logs.',
};

function evidenceList(evidence) {
  if (!evidence) return [];
  if (Array.isArray(evidence)) return evidence.map(String);
  if (Array.isArray(evidence.items)) return evidence.items.map(String);
  return Object.entries(evidence)
    .filter(([key]) => !['signature', 'ui_type', 'recommendation', 'payment_method', 'source'].includes(key))
    .map(([key, value]) => `${key.replace(/_/g, ' ')}: ${typeof value === 'object' ? JSON.stringify(value) : value}`);
}

let lastRiskScan = 0;
/** Detects risk signals in recent real transactions and files them as risk_alerts (deduplicated). */
async function scanRiskSignals() {
  if (Date.now() - lastRiskScan < 120000) return;
  lastRiskScan = Date.now();
  try {
    const [txs, existing, providers, names] = await Promise.all([
      fetchAll(() => supabase.from('transactions').select('id,public_id,merchant_id,status,amount_minor,created_at,merchant_order_ref,payer_account_masked,customer_id,provider_id,failure_message')
        .gte('created_at', isoDaysAgo(30)).order('created_at', { ascending: true }), { max: 20000 }),
      rows(supabase.from('risk_alerts').select('evidence').gte('created_at', isoDaysAgo(45)).limit(5000)),
      providerMap(),
      merchantNames(),
    ]);
    const seen = new Set(existing.map((alert) => alert.evidence?.signature).filter(Boolean));
    const recentCutoff = Date.now() - 7 * DAY;
    const candidates = [];
    const add = (alert) => { if (!seen.has(alert.evidence.signature)) { seen.add(alert.evidence.signature); candidates.push(alert); } };
    const method = (tx) => providers.get(tx.provider_id)?.name || 'Not selected';
    const group = (list, keyFn) => list.reduce((map, tx) => {
      const key = keyFn(tx);
      if (!key) return map;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(tx);
      return map;
    }, new Map());
    const recent = txs.filter((tx) => new Date(tx.created_at).getTime() >= recentCutoff);

    // 1. Repeated failures for the same order/customer within 15 minutes.
    group(recent.filter((tx) => FAILED.includes(tx.status)), (tx) => {
      const who = tx.merchant_order_ref || tx.customer_id || tx.payer_account_masked;
      return who ? `${tx.merchant_id}|${who}` : null;
    }).forEach((list) => {
      for (let i = 0; i + 2 < list.length; i += 1) {
        const span = new Date(list[i + 2].created_at) - new Date(list[i].created_at);
        if (span <= 15 * 60000) {
          const windowTx = list.filter((tx) => Math.abs(new Date(tx.created_at) - new Date(list[i].created_at)) <= 15 * 60000);
          const last = windowTx[windowTx.length - 1];
          add({
            type: 'multiple_failures', severity: windowTx.length >= 5 ? 'high' : 'medium', title: RISK_TITLES.repeated_failed_transactions,
            description: 'Multiple payment attempts for the same order or customer failed in a short period.',
            merchant_id: last.merchant_id, transaction_id: last.id, amount_minor: last.amount_minor,
            evidence: {
              signature: `fail:${list[i].id}`, ui_type: 'repeated_failed_transactions', payment_method: method(last), source: 'admin-dashboard-scan',
              items: [
                `${windowTx.length} failed attempts within ${Math.max(1, Math.round(span / 60000))} minutes${last.merchant_order_ref ? ` for order ${last.merchant_order_ref}` : ''}.`,
                `Transactions: ${windowTx.slice(0, 5).map((tx) => tx.public_id).join(', ')}.`,
                last.failure_message ? `Latest failure: ${last.failure_message}.` : 'No provider failure message was recorded.',
              ],
            },
          });
          break;
        }
      }
    });

    // 2. Possible duplicate payments: several paid transactions for the same order and amount.
    group(recent.filter((tx) => PAID.includes(tx.status) && tx.merchant_order_ref), (tx) => `${tx.merchant_id}|${tx.merchant_order_ref}|${tx.amount_minor}`)
      .forEach((list) => {
        if (list.length < 2) return;
        const last = list[list.length - 1];
        add({
          type: 'suspicious_transaction', severity: 'high', title: RISK_TITLES.possible_duplicate_payment,
          description: `${list.length} successful payments share the merchant order reference ${last.merchant_order_ref} and amount.`,
          merchant_id: last.merchant_id, transaction_id: last.id, amount_minor: last.amount_minor,
          evidence: {
            signature: `dup:${list.map((tx) => tx.id).sort().join(',')}`, ui_type: 'possible_duplicate_payment', payment_method: method(last), source: 'admin-dashboard-scan',
            items: [`Transactions ${list.map((tx) => tx.public_id).join(', ')} match order ${last.merchant_order_ref}.`, `Each payment is BDT ${major(last.amount_minor).toLocaleString('en-IN')}.`, 'Confirm with the provider whether the customer was charged more than once.'],
          },
        });
      });

    // 3. Unusual amounts: ≥10× the merchant's 30-day median paid amount (min. 5 samples).
    group(txs.filter((tx) => PAID.includes(tx.status)), (tx) => tx.merchant_id).forEach((list) => {
      if (list.length < 5) return;
      const amounts = list.map((tx) => Number(tx.amount_minor)).sort((a, b) => a - b);
      const median = amounts[Math.floor(amounts.length / 2)];
      list.filter((tx) => new Date(tx.created_at).getTime() >= recentCutoff && Number(tx.amount_minor) >= median * 10 && Number(tx.amount_minor) >= 1000000)
        .forEach((tx) => add({
          type: 'suspicious_transaction', severity: Number(tx.amount_minor) >= median * 25 ? 'high' : 'medium', title: RISK_TITLES.unusual_transaction_amount,
          description: 'Transaction amount is substantially above this merchant’s recent typical range.',
          merchant_id: tx.merchant_id, transaction_id: tx.id, amount_minor: tx.amount_minor,
          evidence: {
            signature: `amt:${tx.id}`, ui_type: 'unusual_transaction_amount', payment_method: method(tx), source: 'admin-dashboard-scan',
            items: [`Amount is BDT ${major(tx.amount_minor).toLocaleString('en-IN')}.`, `That is ${round1(Number(tx.amount_minor) / median)}× the merchant’s 30-day median (BDT ${major(median).toLocaleString('en-IN')}).`],
          },
        }));
    });

    // 4. Unusual frequency: more than 5 attempts from the same payer within 10 minutes.
    group(recent, (tx) => (tx.payer_account_masked || tx.customer_id ? `${tx.merchant_id}|${tx.payer_account_masked || tx.customer_id}` : null)).forEach((list) => {
      for (let i = 0; i + 5 < list.length; i += 1) {
        if (new Date(list[i + 5].created_at) - new Date(list[i].created_at) <= 10 * 60000) {
          const last = list[i + 5];
          add({
            type: 'velocity_breach', severity: 'medium', title: RISK_TITLES.unusual_transaction_frequency,
            description: 'Transaction attempts from one customer are arriving more frequently than usual.',
            merchant_id: last.merchant_id, transaction_id: last.id, amount_minor: last.amount_minor,
            evidence: {
              signature: `freq:${list[i].id}`, ui_type: 'unusual_transaction_frequency', payment_method: method(last), source: 'admin-dashboard-scan',
              items: ['6 or more attempts observed within 10 minutes.', `Transactions: ${list.slice(i, i + 6).map((tx) => tx.public_id).join(', ')}.`, `Merchant: ${names.get(last.merchant_id) || last.merchant_id}.`],
            },
          });
          break;
        }
      }
    });

    if (candidates.length) {
      await one(supabase.from('risk_alerts').insert(candidates.slice(0, 25).map((alert) => ({ ...alert, status: 'open' }))));
      invalidate('risk');
    }
  } catch (error) {
    console.error('Risk signal scan failed', error);
  }
}

async function riskRecords() {
  return cached('risk:list', 8000, async () => {
    await scanRiskSignals();
    const [alerts, audits, providers] = await Promise.all([
      fetchAll(() => supabase.from('risk_alerts')
        .select('id,alert_ref,type,severity,status,title,description,transaction_id,merchant_id,amount_minor,evidence,resolved_at,resolution_note,created_at,updated_at,merchants(business_name),transactions(public_id,provider_id)')
        .order('created_at', { ascending: false }), { max: 5000 }),
      rows(supabase.from('audit_logs').select(AUDIT_SELECT).eq('entity_type', 'risk_alert').order('created_at').limit(2000)),
      providerMap(),
    ]);
    const reviews = new Map();
    audits.forEach((row) => {
      const key = String(row.entity_id);
      if (!reviews.has(key)) reviews.set(key, []);
      reviews.get(key).push({ at: row.created_at, actor: row.actor_name || 'Admin', previousStatus: row.metadata?.previousStatus || '', status: row.metadata?.status || '', note: row.metadata?.note || '' });
    });
    return alerts.map((alert) => {
      const type = alert.evidence?.ui_type || RISK_TYPE_FROM_DB[alert.type] || 'suspicious_merchant_activity';
      const history = reviews.get(alert.id) || [];
      return {
        id: alert.alert_ref,
        uuid: alert.id,
        type,
        dbType: alert.type,
        title: alert.title || RISK_TITLES[type],
        severity: alert.severity,
        status: alert.status === 'escalated' ? 'investigating' : alert.status,
        createdAt: alert.created_at,
        merchantId: alert.merchant_id || '',
        merchantName: alert.merchants?.business_name || 'Platform',
        transactionId: alert.transactions?.public_id || '',
        amount: alert.amount_minor ? major(alert.amount_minor) : 0,
        paymentMethod: alert.evidence?.payment_method || providers.get(alert.transactions?.provider_id)?.name || '—',
        summary: alert.description || alert.title,
        evidence: evidenceList(alert.evidence),
        recommendation: alert.evidence?.recommendation || RISK_RECOMMENDATION[type],
        review: history[history.length - 1] || (alert.resolution_note ? { at: alert.resolved_at, actor: 'Admin', status: alert.status, note: alert.resolution_note } : null),
        reviewHistory: history,
      };
    });
  });
}

/* ---------- admin users ---------- */
const PERMISSION_LABEL_FALLBACK = (code) => code.replace(/[._]/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

async function accessOptions() {
  return cached('admins:options', 60000, async () => {
    const [roles, permissions, links] = await Promise.all([
      rows(supabase.from('roles').select('id,name,display_name').order('created_at')),
      rows(supabase.from('permissions').select('id,code,description').order('code')),
      rows(supabase.from('role_permissions').select('role_id,permission_id')),
    ]);
    const codeById = new Map(permissions.map((permission) => [permission.id, permission.code]));
    const rolePermissions = {};
    roles.forEach((role) => {
      rolePermissions[role.display_name] = role.name === 'super_admin'
        ? permissions.map((permission) => permission.code)
        : links.filter((link) => link.role_id === role.id).map((link) => codeById.get(link.permission_id)).filter(Boolean);
    });
    return {
      roles: roles.map((role) => role.display_name),
      roleRows: roles,
      permissions: permissions.map((permission) => ({ key: permission.code, label: permission.description || PERMISSION_LABEL_FALLBACK(permission.code) })),
      rolePermissions,
    };
  });
}

async function adminRows() {
  return rows(supabase.from('admin_users')
    .select('profile_id,status,last_login_ip,locked_until,deleted_at,created_at,role_id,roles(name,display_name),profiles(full_name,email,phone,avatar_url,job_title,last_login_at)')
    .is('deleted_at', null));
}

async function loginHistory(profileIds) {
  if (!profileIds.length) return new Map();
  const data = await rows(supabase.from('audit_logs').select(AUDIT_SELECT)
    .in('actor_profile_id', profileIds).in('action', ['auth.login', 'auth.logout'])
    .order('created_at', { ascending: false }).limit(300));
  const map = new Map();
  data.forEach((row) => {
    if (!map.has(row.actor_profile_id)) map.set(row.actor_profile_id, []);
    const list = map.get(row.actor_profile_id);
    if (list.length >= 10) return;
    list.push({
      at: row.created_at,
      location: row.metadata?.timeZone || 'Not recorded',
      ipAddress: row.ip_address || '—',
      device: row.metadata?.device || deviceLabel(row.user_agent || ''),
      outcome: row.action === 'auth.login' ? 'Success · signed in' : 'Success · signed out',
      twoFactor: Boolean(row.metadata?.aal2),
    });
  });
  return map;
}

function mapAdmin(row, access, history, options) {
  const role = row.roles?.display_name || 'Admin';
  return {
    id: row.profile_id,
    name: row.profiles?.full_name || row.profiles?.email || 'Admin',
    email: row.profiles?.email || '',
    role,
    roleName: row.roles?.name || '',
    jobTitle: row.profiles?.job_title || '',
    phone: row.profiles?.phone || '',
    avatarDataUrl: row.profiles?.avatar_url || '',
    status: row.status === 'active' ? 'active' : 'inactive',
    dbStatus: row.status,
    invitationStatus: row.status === 'invited' ? 'pending' : 'accepted',
    twoFactorEnabled: Boolean(access.twoFactorEnabled),
    twoFactorRequired: Boolean(access.twoFactorRequired),
    requireApprovedNetwork: Boolean(access.requireApprovedNetwork),
    allowedIpRanges: Array.isArray(access.allowedIpRanges) ? access.allowedIpRanges : [],
    permissions: options.rolePermissions[role] || [],
    lastLoginAt: row.profiles?.last_login_at || null,
    createdAt: row.created_at,
    loginHistory: history || [],
  };
}

async function adminRecords() {
  return cached('admins:list', 8000, async () => {
    const [list, accessRows, options] = await Promise.all([adminRows(), getSettingsByPrefix('admin_access.'), accessOptions()]);
    const access = new Map(accessRows.map((row) => [row.key.slice('admin_access.'.length), row.value || {}]));
    const history = await loginHistory(list.map((row) => row.profile_id));
    return list.map((row) => mapAdmin(row, access.get(row.profile_id) || {}, history.get(row.profile_id), options));
  });
}

async function myTwoFactorEnrolled() {
  try {
    const { data } = await supabase.auth.mfa.listFactors();
    return Boolean(data?.totp?.some((factor) => factor.status === 'verified'));
  } catch {
    return false;
  }
}

function validIpRange(value) {
  const [address, prefix] = String(value).split('/');
  const octets = address.split('.');
  return octets.length === 4
    && octets.every((octet) => /^\d{1,3}$/.test(octet) && Number(octet) <= 255)
    && (prefix === undefined || (/^\d{1,2}$/.test(prefix) && Number(prefix) <= 32));
}

/* ---------- preferences ---------- */
const LOCAL_PREFS_KEY = 'pg-admin-preferences';
const DEFAULT_ADMIN_SETTINGS = { timeZone: 'Asia/Dhaka', dateFormat: 'medium', defaultRange: '30d' };
const ADMIN_SETTINGS_OPTIONS = {
  timeZones: [
    { value: 'Asia/Dhaka', label: 'Dhaka (UTC+06:00)' },
    { value: 'UTC', label: 'Coordinated Universal Time (UTC)' },
    { value: 'Asia/Singapore', label: 'Singapore (UTC+08:00)' },
  ],
  dateFormats: [
    { value: 'medium', label: 'Nov 25, 2026 · 14:32' },
    { value: 'numeric', label: '25/11/2026 · 14:32' },
    { value: 'iso', label: '2026-11-25 · 14:32' },
  ],
  ranges: [
    { value: '7d', label: 'Last 7 days' },
    { value: '30d', label: 'Last 30 days' },
    { value: '90d', label: 'Last 90 days' },
  ],
};

const ALERT_PREFERENCE_RULES = {
  merchant_registration: { label: 'New merchant registration', description: 'Notify when a merchant submits a registration application.' },
  provider_downtime: { label: 'Provider downtime', description: 'Alert when a payment provider remains unavailable.', threshold: { field: 'thresholdMinutes', label: 'Downtime before alert', unit: 'minutes', min: 1, max: 1440, step: 1, defaultValue: 5 } },
  transaction_failure: { label: 'High transaction failure rate', description: 'Alert when failures exceed the rate across a minimum transaction sample.', threshold: { field: 'thresholdPercent', label: 'Failure rate', unit: '%', min: 1, max: 100, step: 0.1, defaultValue: 5 }, secondaryThreshold: { field: 'minimumTransactions', label: 'Minimum transactions', unit: 'transactions', min: 1, max: 10000, step: 1, defaultValue: 20 } },
  suspicious_activity: { label: 'Suspicious activity', description: 'Alert when risk activity reaches the configured score.', threshold: { field: 'minimumRiskScore', label: 'Minimum risk score', unit: '/ 100', min: 1, max: 100, step: 1, defaultValue: 75 } },
  failed_settlement: { label: 'Failed settlement', description: 'Alert when a settlement fails and meets the minimum amount.', threshold: { field: 'minimumAmount', label: 'Minimum settlement amount', unit: 'BDT', min: 0, max: 100000000, step: 100, defaultValue: 0 } },
  reconciliation_mismatch: { label: 'Reconciliation mismatch', description: 'Alert when unmatched or mismatched records meet the amount threshold.', threshold: { field: 'minimumAmount', label: 'Minimum mismatch amount', unit: 'BDT', min: 0, max: 100000000, step: 100, defaultValue: 1000 } },
  refund_status: { label: 'Refund status', description: 'Notify when a refund is approved, rejected, completed, or fails.' },
  system_maintenance: { label: 'System maintenance', description: 'Notify about scheduled maintenance and service-impacting updates.' },
};
const DEFAULT_ALERT_PREFERENCES = Object.fromEntries(Object.entries(ALERT_PREFERENCE_RULES).map(([key, rule]) => [key, {
  enabled: true,
  inApp: true,
  email: key === 'system_maintenance',
  ...(rule.threshold ? { [rule.threshold.field]: rule.threshold.defaultValue } : {}),
  ...(rule.secondaryThreshold ? { [rule.secondaryThreshold.field]: rule.secondaryThreshold.defaultValue } : {}),
}]));

async function alertPreferences() {
  const ctx = await adminContext();
  const saved = await getSetting(`alert_preferences.${ctx.userId}`, {});
  const preferences = {};
  Object.keys(ALERT_PREFERENCE_RULES).forEach((key) => { preferences[key] = { ...DEFAULT_ALERT_PREFERENCES[key], ...(saved?.[key] || {}) }; });
  return preferences;
}

/* ---------- notifications (derived from live data) ---------- */
const READ_KEY = 'pg.admin.notifications.read';
const readSet = () => { try { return new Set(JSON.parse(localStorage.getItem(READ_KEY) || '[]')); } catch { return new Set(); } };
const saveReadSet = (set) => { try { localStorage.setItem(READ_KEY, JSON.stringify([...set].slice(-500))); } catch { /* storage full */ } };

async function buildNotifications() {
  const ctx = await adminContext();
  const prefs = await alertPreferences();
  const [alerts, pendingMerchants, dayTx, providers, settlements, pendingRefunds, batches, stored] = await Promise.all([
    rows(supabase.from('risk_alerts').select('id,alert_ref,severity,title,created_at').in('status', ['open', 'investigating']).order('created_at', { ascending: false }).limit(200)),
    rows(supabase.from('merchants').select('id,business_name,created_at').eq('status', 'pending').is('deleted_at', null).order('created_at', { ascending: false }).limit(20)),
    rows(supabase.from('transactions').select('status,created_at').gte('created_at', isoDaysAgo(1)).limit(5000)),
    providerRows(),
    rows(supabase.from('settlements').select('id,settlement_ref,net_minor,status,updated_at').in('status', ['failed', 'on_hold']).order('updated_at', { ascending: false }).limit(20)),
    rows(supabase.from('refunds').select('id,public_id,status,created_at,updated_at').in('status', ['pending', 'failed']).order('created_at', { ascending: false }).limit(20)),
    getSettingsByPrefix('reconciliation.batch.'),
    rows(supabase.from('notifications').select('id,category,level,title,link_url,read_at,created_at,recipient_profile_id')
      .eq('audience', 'admin').or(`recipient_profile_id.is.null,recipient_profile_id.eq.${ctx.userId}`)
      .order('created_at', { ascending: false }).limit(50)),
  ]);
  const read = readSet();
  const list = [];
  const push = (item) => list.push({ ...item, read: read.has(item.id) });

  const severe = alerts.filter((alert) => alert.severity === 'high' || alert.severity === 'critical');
  const scoreThreshold = Number(prefs.suspicious_activity.minimumRiskScore) || 75;
  const flagged = scoreThreshold >= 50 ? severe : alerts;
  if (flagged.length) {
    push({ id: `risk-${flagged[0].id}-${flagged.length}`, category: 'suspicious_activity', title: `${flagged.length} ${scoreThreshold >= 50 ? 'high-severity ' : ''}risk alert${flagged.length === 1 ? '' : 's'} need${flagged.length === 1 ? 's' : ''} review`, createdAt: flagged[0].created_at, level: 'danger', page: 'risk' });
  }
  pendingMerchants.forEach((merchant) => push({ id: `merchant-${merchant.id}`, category: 'merchant_registration', title: `New merchant application received · ${merchant.business_name}`, createdAt: merchant.created_at, level: 'info', page: 'merchants' }));

  const decided = dayTx.filter((tx) => PAID.includes(tx.status) || FAILED.includes(tx.status));
  const failedCount = dayTx.filter((tx) => FAILED.includes(tx.status)).length;
  const failureRate = pct(failedCount, decided.length);
  if (decided.length >= (Number(prefs.transaction_failure.minimumTransactions) || 20) && failureRate >= (Number(prefs.transaction_failure.thresholdPercent) || 5)) {
    const latestFailed = dayTx.filter((tx) => FAILED.includes(tx.status)).sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
    push({ id: `failure-rate-${dayKey(Date.now())}`, category: 'transaction_failure', title: `Transaction failure rate is ${failureRate}% over the last 24 hours`, createdAt: latestFailed?.created_at || nowIso(), level: 'danger', page: 'transactions' });
  }
  const downMinutes = Number(prefs.provider_downtime.thresholdMinutes) || 5;
  providers.filter((provider) => provider.is_active && provider.last_health_check_at && ['down', 'degraded'].includes(provider.health_status)
    && Date.now() - new Date(provider.last_health_check_at) >= 0 && (provider.health_status === 'degraded' || Date.now() - new Date(provider.last_health_check_at) >= downMinutes * 60000))
    .forEach((provider) => push({ id: `provider-${provider.id}-${provider.health_status}`, category: 'provider_downtime', title: `${provider.name} provider is ${provider.health_status === 'down' ? 'unavailable' : 'degraded'}`, createdAt: provider.last_health_check_at, level: 'warning', page: 'monitor' }));
  const minSettlement = toMinor(prefs.failed_settlement.minimumAmount || 0);
  settlements.filter((settlement) => Number(settlement.net_minor) >= minSettlement)
    .forEach((settlement) => push({ id: `settlement-${settlement.id}-${settlement.status}`, category: 'failed_settlement', title: `Settlement ${settlement.settlement_ref} is ${settlement.status === 'failed' ? 'failed' : 'on hold'}`, createdAt: settlement.updated_at, level: 'danger', page: 'finance' }));
  batches.forEach((row) => {
    const batch = row.value || {};
    const pending = Object.values(batch.summary || {}).length ? batch.summary.pendingReview : null;
    if (pending) push({ id: `recon-${batch.id}-${pending}`, category: 'reconciliation_mismatch', title: `Provider statement ${batch.filename || batch.id} has ${pending} unreviewed exception${pending === 1 ? '' : 's'}`, createdAt: batch.importedAt || row.updated_at, level: 'warning', page: 'reconciliation' });
  });
  pendingRefunds.forEach((refund) => push({ id: `refund-${refund.id}-${refund.status}`, category: 'refund_status', title: refund.status === 'failed' ? `Refund ${refund.public_id} failed and needs review` : `Refund ${refund.public_id} needs review`, createdAt: refund.updated_at || refund.created_at, level: refund.status === 'failed' ? 'warning' : 'info', page: 'refunds' }));
  const CATEGORY_FROM_DB = { risk: 'suspicious_activity', security: 'suspicious_activity', refund: 'refund_status', payout: 'failed_settlement', gateway: 'provider_downtime', payment_failed: 'transaction_failure', system: 'system_maintenance' };
  stored.forEach((row) => list.push({
    id: `db-${row.id}`, dbId: row.id, category: CATEGORY_FROM_DB[row.category] || 'system_maintenance', title: row.title, createdAt: row.created_at,
    level: row.level === 'error' ? 'danger' : row.level === 'warning' ? 'warning' : 'info',
    read: Boolean(row.read_at) || read.has(`db-${row.id}`),
    page: (row.link_url || '').replace(/^#/, '') || 'alerts',
  }));
  return list
    .filter((item) => prefs[item.category]?.enabled !== false && prefs[item.category]?.inApp !== false)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

/* ---------- reconciliation ---------- */
function buildReconciliationBatch(batch, providerTxs) {
  const records = Array.isArray(batch.records) ? batch.records : [];
  const reviews = batch.reviews || {};
  const dates = records.map((record) => Date.parse(record.settledAt)).filter(Number.isFinite);
  const from = dates.length ? Math.min(...dates) - 3 * DAY : Date.parse(batch.importedAt) - 30 * DAY;
  const to = dates.length ? Math.max(...dates) + DAY : Date.parse(batch.importedAt);
  const transactions = providerTxs.filter((tx) => {
    const at = Date.parse(tx.created_at);
    return at >= from && at <= to;
  });
  const referenceCounts = records.reduce((counts, record) => {
    const key = record.providerReference || record.transactionId;
    if (key) counts.set(key, (counts.get(key) || 0) + 1);
    return counts;
  }, new Map());
  const seen = new Set();
  const matched = new Set();
  const internal = (tx) => ({ id: tx.public_id, amount: major(tx.amount_minor), status: uiTxStatus(tx.status), reference: tx.merchant_order_ref || '—' });
  const providerRows = records.map((record, index) => {
    const key = record.providerReference || record.transactionId;
    const tx = record.providerReference
      ? providerTxs.find((item) => item.provider_reference === record.providerReference) || (record.transactionId && providerTxs.find((item) => item.public_id === record.transactionId))
      : providerTxs.find((item) => item.public_id === record.transactionId);
    if (tx) matched.add(tx.id);
    const duplicate = Boolean(key && referenceCounts.get(key) > 1 && seen.has(key));
    if (key) seen.add(key);
    const exceptionType = duplicate ? 'duplicate'
      : !tx ? 'missing_internal'
        : toMinor(record.amount) !== Number(tx.amount_minor) ? 'amount_mismatch' : 'matched';
    const id = `${batch.id}-provider-${index + 1}`;
    return {
      id, source: 'provider',
      providerReference: record.providerReference || '', transactionId: record.transactionId || tx?.public_id || '',
      amount: Number(record.amount), currency: record.currency || 'BDT', providerStatus: record.status || 'settled', settledAt: record.settledAt || '',
      internalTransaction: tx ? internal(tx) : null,
      exceptionType, reviewStatus: reviews[id] ? 'reviewed' : 'open', review: reviews[id] || null,
    };
  });
  const missingRows = transactions
    .filter((tx) => PAID.includes(tx.status) && !matched.has(tx.id))
    .map((tx) => {
      const id = `${batch.id}-internal-${tx.public_id}`;
      return {
        id, source: 'internal', providerReference: tx.provider_reference || '', transactionId: tx.public_id,
        amount: major(tx.amount_minor), currency: tx.currency || 'BDT', providerStatus: '', settledAt: '',
        internalTransaction: internal(tx), exceptionType: 'missing_provider',
        reviewStatus: reviews[id] ? 'reviewed' : 'open', review: reviews[id] || null,
      };
    });
  const allRows = [...providerRows, ...missingRows];
  const exceptionCount = allRows.filter((row) => row.exceptionType !== 'matched').length;
  const pendingReviewCount = allRows.filter((row) => row.exceptionType !== 'matched' && row.reviewStatus !== 'reviewed').length;
  return {
    id: batch.id, providerId: String(batch.providerId), providerName: batch.providerName, filename: batch.filename, importedAt: batch.importedAt,
    records,
    recordCount: records.length,
    matchedCount: allRows.filter((row) => row.exceptionType === 'matched').length,
    exceptionCount,
    pendingReviewCount,
    status: pendingReviewCount ? 'review_required' : 'reconciled',
    rows: allRows,
  };
}

async function reconciliationBatches() {
  const settings = await getSettingsByPrefix('reconciliation.batch.');
  const batches = settings.map((row) => row.value).filter((batch) => batch && batch.id);
  const providerIds = [...new Set(batches.map((batch) => Number(batch.providerId)))];
  const txs = providerIds.length
    ? await fetchAll(() => supabase.from('transactions').select('id,public_id,provider_id,status,amount_minor,currency,created_at,merchant_order_ref,provider_reference').in('provider_id', providerIds).order('created_at', { ascending: false }), { max: 20000 })
    : [];
  return batches
    .map((batch) => buildReconciliationBatch(batch, txs.filter((tx) => tx.provider_id === Number(batch.providerId))))
    .sort((a, b) => new Date(b.importedAt) - new Date(a.importedAt));
}

async function saveBatchSummary(batchId) {
  const raw = await getSetting(`reconciliation.batch.${batchId}`);
  if (!raw) return null;
  const built = (await reconciliationBatches()).find((batch) => batch.id === batchId);
  if (built) {
    raw.summary = { matched: built.matchedCount, exceptions: built.exceptionCount, pendingReview: built.pendingReviewCount };
    await putSetting(`reconciliation.batch.${batchId}`, raw, 'Provider statement imported for reconciliation');
  }
  return built;
}

/* ---------- finance ---------- */
function providerFeeEstimate(provider, amountMinor) {
  if (!provider) return 0;
  return Math.round(amountMinor * (Number(provider.fee_percent) || 0) / 100) + (Number(provider.fee_fixed_minor) || 0);
}

/* ---------- system health ---------- */
function healthFromRate(errorRate, avgMs) {
  if (errorRate >= 5 || avgMs >= 3000) return 'red';
  if (errorRate >= 1 || avgMs >= 1200) return 'yellow';
  return 'green';
}
const SERVICE_HEALTH = { operational: 'green', degraded: 'yellow', maintenance: 'yellow', partial_outage: 'red', major_outage: 'red' };

/* ======================================================================
   Public API — same method names and DTO shapes the pages already use.
   ====================================================================== */
const DataService = {
  isDemoMode() { return false; },

  /* ----- dashboard analytics ----- */
  async getKpis(range = '30d') {
    const days = rangeDays(range);
    const [txs, refunds, openRisk] = await Promise.all([
      txWindow(days),
      count(supabase.from('refunds').select('id', { count: 'exact', head: true }).gte('created_at', isoDaysAgo(days))),
      count(supabase.from('risk_alerts').select('id', { count: 'exact', head: true }).in('status', ['open', 'investigating'])),
    ]);
    const paid = txs.filter((tx) => PAID.includes(tx.status));
    const failed = txs.filter((tx) => FAILED.includes(tx.status));
    const pending = txs.filter((tx) => OPEN.includes(tx.status));
    const spark = (fn) => {
      const buckets = Array(13).fill(0);
      const span = days * DAY;
      txs.forEach((tx) => {
        const index = 12 - Math.floor((Date.now() - new Date(tx.created_at)) / (span / 13));
        if (index >= 0 && index < 13) buckets[index] += fn(tx);
      });
      return buckets;
    };
    return {
      totalTransactions: txs.length,
      successfulTransactions: paid.length,
      failedTransactions: failed.length,
      pendingTransactions: pending.length,
      totalVolume: major(paid.reduce((sum, tx) => sum + Number(tx.amount_minor), 0)),
      totalRefunds: refunds,
      successRate: pct(paid.length, paid.length + failed.length),
      totalRevenue: major(paid.reduce((sum, tx) => sum + Number(tx.fee_minor || 0), 0)),
      riskAlerts: openRisk,
      sparks: {
        totalTransactions: spark(() => 1),
        successRate: spark((tx) => (PAID.includes(tx.status) ? 1 : 0)),
        totalRevenue: spark((tx) => (PAID.includes(tx.status) ? major(tx.fee_minor) : 0)),
        riskAlerts: Array(13).fill(0),
      },
    };
  },

  async getTransactionSeries(period = 'month') {
    const cfg = { week: { points: 7, step: 1 }, month: { points: 30, step: 1 }, quarter: { points: 13, step: 7 } }[period] || { points: 30, step: 1 };
    const txs = await txWindow(cfg.points * cfg.step + 1);
    const today = Date.parse(`${dayKey(Date.now())}T00:00:00Z`);
    const series = Array.from({ length: cfg.points }, (_, i) => {
      const d = new Date(today - (cfg.points - 1 - i) * cfg.step * DAY);
      return {
        date: d.toISOString().slice(0, 10),
        label: period === 'week'
          ? d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
          : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }),
        successful: 0, failed: 0, pending: 0, volume: 0,
      };
    });
    txs.forEach((tx) => {
      const daysAgo = Math.round((today - Date.parse(`${dayKey(tx.created_at)}T00:00:00Z`)) / DAY);
      const index = cfg.points - 1 - Math.floor(daysAgo / cfg.step);
      if (index < 0 || index >= cfg.points) return;
      const point = series[index];
      if (PAID.includes(tx.status)) { point.successful += 1; point.volume += major(tx.amount_minor); }
      else if (FAILED.includes(tx.status)) point.failed += 1;
      else point.pending += 1;
    });
    series.forEach((point) => { point.volume = Math.round(point.volume * 100) / 100; });
    return series;
  },

  async getPaymentMethodDistribution(range = '30d') {
    const [txs, providers] = await Promise.all([txWindow(rangeDays(range)), providerMap()]);
    const counts = new Map();
    txs.forEach((tx) => { if (tx.provider_id) counts.set(tx.provider_id, (counts.get(tx.provider_id) || 0) + 1); });
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, total], index) => {
        const provider = providers.get(id);
        return { code: provider?.code || String(id), name: provider?.name || `Provider ${id}`, color: provider?.brand_color || PALETTE[index % PALETTE.length], count: total };
      });
  },

  async getDailyActivity() {
    const series = await DataService.getTransactionSeries('week');
    return series.map((day) => ({ date: day.date, label: day.label, total: day.successful + day.failed + day.pending }));
  },

  /* ----- providers ----- */
  async getProviders() {
    return (await providerRecords()).filter((provider) => provider.isEnabled);
  },
  getProviderRecords() { return providerRecords(); },
  async getProvider(id) {
    const provider = (await providerRecords()).find((item) => item.id === String(id));
    if (!provider) throw new Error(`Provider not found: ${id}`);
    return provider;
  },
  async saveProvider(id, changes) {
    const input = { ...changes };
    const credentials = input.credentials || {};
    delete input.credentials;
    if (Object.values(credentials).some((value) => typeof value === 'string' && value.trim())) {
      throw new Error('Provider API credentials are stored server-side only (Supabase secrets or the provider_credentials table via the service role). They are never saved from the browser.');
    }
    const limitMinor = input.transactionLimit ? toMinor(input.transactionLimit) : null;
    if (!id) {
      const methods = await paymentMethods();
      const method = methods.find((item) => item.code === TYPE_METHOD[input.type]);
      if (!method) throw new Error('Choose a valid provider type');
      const created = await one(supabase.from('payment_providers').insert({
        code: clean(input.code).toLowerCase(), name: clean(input.name), payment_method_id: method.id,
        is_active: false, integration_status: 'pending', health_status: null,
        max_amount_minor: limitMinor,
        config: { ...(input.apiBaseUrl ? { api_base_url: input.apiBaseUrl } : {}), ...(input.dailyLimit ? { daily_limit_minor: toMinor(input.dailyLimit) } : {}), routing_priority: 'fallback' },
        sort_order: 900,
      }).select('id,name').single());
      await recordAudit({
        action: 'provider.configuration.created', label: 'Added payment provider configuration', category: 'provider',
        entityType: 'provider', entityId: created.id, target: `${created.name} · ${input.code}`,
        changes: diffChanges({}, { name: input.name, type: input.type, transactionLimit: input.transactionLimit ?? null, dailyLimit: input.dailyLimit ?? null }),
      });
      invalidate('providers');
      return DataService.getProvider(created.id);
    }
    const previous = await DataService.getProvider(id);
    if (input.isEnabled && !previous.isEnabled && !previous.credentialsConfigured) {
      throw new Error(`${previous.name} has no live integration yet (integration status: ${previous.integrationStatus}). Configure it server-side before enabling.`);
    }
    const update = {};
    if (input.name !== undefined) update.name = clean(input.name) || previous.name;
    if (input.isEnabled !== undefined) update.is_active = Boolean(input.isEnabled);
    if (input.transactionLimit !== undefined) update.max_amount_minor = limitMinor;
    const configPatch = {};
    if (input.apiBaseUrl !== undefined) configPatch.api_base_url = clean(input.apiBaseUrl) || null;
    if (input.dailyLimit !== undefined) configPatch.daily_limit_minor = input.dailyLimit ? toMinor(input.dailyLimit) : null;
    await updateProviderConfig(id, configPatch, update);
    invalidate('providers');
    const next = await DataService.getProvider(id);
    const fields = Object.keys(input).filter((field) => field !== 'type' && field !== 'code');
    await recordAudit({
      action: 'provider.configuration.updated', label: input.isEnabled !== undefined && fields.length === 1 ? `${next.isEnabled ? 'Enabled' : 'Disabled'} payment provider` : 'Updated payment provider configuration',
      category: 'provider', entityType: 'provider', entityId: id, target: `${next.name} · ${next.code}`,
      changes: diffChanges(previous, next, fields),
    });
    return next;
  },
  async saveProviderRouting(routes) {
    const before = await providerRecords();
    await applyPriorityRoutes(routes);
    const after = await providerRecords();
    const nameOf = (list, id) => list.find((provider) => provider.id === String(id))?.name || '—';
    await recordAudit({
      action: 'routing.provider_priority.updated', label: 'Updated primary and fallback provider routing', category: 'routing',
      entityType: 'routing', entityId: 'provider-priorities', target: 'Provider routing priorities',
      changes: routes.flatMap((route) => {
        const prevPrimary = before.find((provider) => provider.type === route.type && provider.priority === 'primary');
        return [
          { field: `${route.type} primary provider`, previousValue: prevPrimary?.name || '—', updatedValue: nameOf(after, route.primaryProviderId) },
          { field: `${route.type} fallback provider`, previousValue: nameOf(before, prevPrimary?.fallbackProviderId), updatedValue: nameOf(after, route.fallbackProviderId) },
        ];
      }),
    });
    return { ok: true };
  },

  /* ----- smart routing ----- */
  async getRoutingConfig() {
    const [providers, ruleRows, autoFailover, decisionsRaw, txs, attempts] = await Promise.all([
      providerRecords(),
      rows(supabase.from('routing_rules').select('id,name,priority,status,fallback_enabled,routing_rule_conditions(field,operator,value),routing_rule_targets(provider_id,priority)')
        .is('merchant_id', null).neq('status', 'inactive').order('priority')),
      getSetting('routing.auto_failover', true),
      rows(supabase.from('routing_decisions').select('id,created_at,decision_ms,selected_provider_id,transactions(public_id,amount_minor,status,provider_id)').order('created_at', { ascending: false }).limit(10)),
      txWindow(30),
      rows(supabase.from('payment_attempts').select('transaction_id,provider_id,status').gte('created_at', isoDaysAgo(30)).limit(10000)),
    ]);
    const byId = new Map(providers.map((provider) => [provider.id, provider]));
    const byCode = new Map(providers.map((provider) => [provider.code, provider]));
    const rules = ruleRows.map((rule) => {
      const conditions = rule.routing_rule_conditions || [];
      const targets = [...(rule.routing_rule_targets || [])].sort((a, b) => a.priority - b.priority);
      const methodCondition = conditions.find((condition) => ['provider', 'payment_method', 'method'].includes(condition.field) && condition.operator === 'eq');
      const minCondition = conditions.find((condition) => condition.field === 'amount' && ['gte', 'gt'].includes(condition.operator));
      const maxCondition = conditions.find((condition) => condition.field === 'amount' && ['lte', 'lt'].includes(condition.operator));
      const method = methodCondition && byCode.has(String(methodCondition.value)) ? String(methodCondition.value) : 'any';
      return {
        id: rule.id,
        name: rule.name,
        method,
        minAmount: minCondition ? major(minCondition.value) : 0,
        maxAmount: maxCondition ? major(maxCondition.value) : null,
        primaryProviderId: targets[0] ? String(targets[0].provider_id) : '',
        fallbackProviderId: targets[1] ? String(targets[1].provider_id) : '',
      };
    });
    const primaryByType = new Map(providers.filter((provider) => provider.priority === 'primary').map((provider) => [provider.type, provider.id]));
    const routed = txs.filter((tx) => tx.provider_id);
    const attemptsByTx = attempts.reduce((map, attempt) => {
      if (!map.has(attempt.transaction_id)) map.set(attempt.transaction_id, new Set());
      if (attempt.provider_id) map.get(attempt.transaction_id).add(attempt.provider_id);
      return map;
    }, new Map());
    const failoverTx = routed.filter((tx) => (attemptsByTx.get(tx.id)?.size || 0) > 1);
    const decidedRouted = routed.filter((tx) => PAID.includes(tx.status) || FAILED.includes(tx.status));
    const decidedFailover = failoverTx.filter((tx) => PAID.includes(tx.status) || FAILED.includes(tx.status));
    const isPrimary = (tx) => {
      const provider = byId.get(String(tx.provider_id));
      const primary = provider && primaryByType.get(provider.type);
      return !primary || primary === provider.id;
    };
    const outcome = (tx, selected, primary) => {
      if (FAILED.includes(tx.status)) return 'Provider declined';
      if (OPEN.includes(tx.status)) return 'Awaiting provider';
      return selected === primary ? 'Primary selected' : 'Fallback selected';
    };
    const decisions = decisionsRaw.length
      ? decisionsRaw.filter((row) => row.transactions).map((row) => {
        const selected = byId.get(String(row.selected_provider_id || row.transactions.provider_id));
        const primary = selected ? byId.get(primaryByType.get(selected.type)) || selected : null;
        return { at: row.created_at, transactionId: row.transactions.public_id, method: selected?.name || '—', amount: major(row.transactions.amount_minor), primaryProvider: primary?.name || '—', selectedProvider: selected?.name || '—', outcome: outcome(row.transactions, selected?.name, primary?.name) };
      })
      : routed.slice(0, 10).map((tx) => {
        const selected = byId.get(String(tx.provider_id));
        const primary = selected ? byId.get(primaryByType.get(selected.type)) || selected : null;
        return { at: tx.created_at, transactionId: tx.public_id, method: selected?.name || '—', amount: major(tx.amount_minor), primaryProvider: primary?.name || '—', selectedProvider: selected?.name || '—', outcome: outcome(tx, selected?.name, primary?.name) };
      });
    const decisionTimes = decisionsRaw.map((row) => Number(row.decision_ms)).filter(Number.isFinite);
    return {
      config: { autoFailover: autoFailover !== false, rules },
      providers,
      decisions,
      analytics: {
        routedTransactions: routed.length,
        primarySelections: routed.filter(isPrimary).length,
        failovers: failoverTx.length,
        successRate: pct(decidedRouted.filter((tx) => PAID.includes(tx.status)).length, decidedRouted.length),
        failoverSuccessRate: pct(decidedFailover.filter((tx) => PAID.includes(tx.status)).length, decidedFailover.length),
        avgDecisionMs: decisionTimes.length ? Math.round(decisionTimes.reduce((a, b) => a + b, 0) / decisionTimes.length) : 0,
      },
    };
  },
  async saveRoutingConfig(changes) {
    const providers = await providerRecords();
    const byId = new Map(providers.map((provider) => [provider.id, provider]));
    const enabled = new Set(providers.filter((provider) => provider.isEnabled).map((provider) => provider.id));
    changes.priorityRoutes.forEach((route) => {
      const primary = byId.get(String(route.primaryProviderId));
      const fallback = route.fallbackProviderId ? byId.get(String(route.fallbackProviderId)) : null;
      if (!primary?.isEnabled || primary.type !== route.type || (route.fallbackProviderId && (!fallback?.isEnabled || fallback.type !== route.type))) throw new Error('Provider priorities must use enabled providers of the same type');
      if (route.fallbackProviderId && String(route.fallbackProviderId) === String(route.primaryProviderId)) throw new Error('Primary and fallback providers must be different');
    });
    changes.rules.forEach((rule) => {
      if (!enabled.has(String(rule.primaryProviderId)) || (rule.fallbackProviderId && !enabled.has(String(rule.fallbackProviderId)))) throw new Error('Routing rules must use enabled providers');
      if (rule.fallbackProviderId && rule.fallbackProviderId === rule.primaryProviderId) throw new Error('Primary and fallback providers must be different');
      if (!Number.isFinite(rule.minAmount) || rule.minAmount < 0 || (rule.maxAmount !== null && (!Number.isFinite(rule.maxAmount) || rule.maxAmount < rule.minAmount))) throw new Error('Enter a valid routing amount range');
    });
    changes.providerLimits.forEach(({ transactionLimit, dailyLimit }) => {
      if (!Number.isFinite(transactionLimit) || transactionLimit <= 0 || !Number.isFinite(dailyLimit) || dailyLimit < transactionLimit) throw new Error('Daily limits must be at least the per-transaction limit');
    });
    const before = await DataService.getRoutingConfig();
    const ctx = await adminContext();

    await putSetting('routing.auto_failover', Boolean(changes.autoFailover), 'Fail over to the fallback provider when the primary declines or is unavailable');
    await applyPriorityRoutes(changes.priorityRoutes);
    for (const limit of changes.providerLimits) {
      const provider = byId.get(String(limit.id));
      if (!provider) continue;
      if (provider.transactionLimit === limit.transactionLimit && provider.dailyLimit === limit.dailyLimit) continue;
      await updateProviderConfig(limit.id, { daily_limit_minor: toMinor(limit.dailyLimit) }, { max_amount_minor: toMinor(limit.transactionLimit) });
    }
    await one(supabase.from('routing_rules').delete().is('merchant_id', null));
    for (const [index, rule] of changes.rules.entries()) {
      const primary = byId.get(String(rule.primaryProviderId));
      const label = rule.method === 'any' ? 'Any method' : (byId.get(String(rule.primaryProviderId)) && providers.find((provider) => provider.code === rule.method)?.name) || rule.method;
      const inserted = await one(supabase.from('routing_rules').insert({
        name: `${label} · ৳${rule.minAmount.toLocaleString('en-IN')}${rule.maxAmount == null ? '+' : `–${rule.maxAmount.toLocaleString('en-IN')}`}`.slice(0, 120),
        description: `Route to ${primary?.name || 'primary'}${rule.fallbackProviderId ? ` with fallback ${byId.get(String(rule.fallbackProviderId))?.name}` : ''}`,
        priority: (index + 1) * 10, strategy: 'priority', status: 'active', fallback_enabled: Boolean(changes.autoFailover),
        created_by: ctx.userId, updated_by: ctx.userId,
      }).select('id').single());
      const conditions = [{ rule_id: inserted.id, field: 'amount', operator: 'gte', value: toMinor(rule.minAmount) }];
      if (rule.maxAmount != null) conditions.push({ rule_id: inserted.id, field: 'amount', operator: 'lte', value: toMinor(rule.maxAmount) });
      if (rule.method !== 'any') conditions.push({ rule_id: inserted.id, field: 'provider', operator: 'eq', value: rule.method });
      await one(supabase.from('routing_rule_conditions').insert(conditions));
      const targets = [{ rule_id: inserted.id, provider_id: Number(rule.primaryProviderId), priority: 1, weight: 100 }];
      if (rule.fallbackProviderId) targets.push({ rule_id: inserted.id, provider_id: Number(rule.fallbackProviderId), priority: 2, weight: 100 });
      await one(supabase.from('routing_rule_targets').insert(targets));
    }
    invalidate('providers');
    const after = await DataService.getRoutingConfig();
    const snapshot = (data) => ({
      autoFailover: data.config.autoFailover,
      rules: data.config.rules.map(({ method, minAmount, maxAmount, primaryProviderId, fallbackProviderId }) => ({ method, minAmount, maxAmount, primaryProviderId, fallbackProviderId })),
      priorityRoutes: data.providers.filter((provider) => provider.priority === 'primary').map(({ type, id, fallbackProviderId }) => ({ type, primaryProviderId: id, fallbackProviderId })),
      providerLimits: data.providers.map(({ id, transactionLimit, dailyLimit }) => ({ id, transactionLimit, dailyLimit })),
    });
    await recordAudit({
      action: 'routing.configuration.updated', label: 'Updated smart routing configuration', category: 'routing',
      entityType: 'routing', entityId: 'global', target: 'Routing rules and provider limits',
      changes: diffChanges(snapshot(before), snapshot(after)),
    });
    return { ok: true };
  },

  /* ----- finance ----- */
  async getFinancialData(filters = {}) {
    const range = ['7d', '30d', '90d'].includes(filters.range) ? filters.range : '30d';
    const days = rangeDays(range);
    const [txs, providers, names, settlementRows, refunds] = await Promise.all([
      txWindow(days),
      providerMap(),
      merchantNames(),
      rows(supabase.from('settlements').select('id,settlement_ref,merchant_id,period_start,period_end,txn_count,gross_minor,fee_minor,refund_minor,net_minor,status,paid_at,created_at').gte('period_end', dayKey(Date.now() - days * DAY)).order('period_end', { ascending: false }).limit(1000)),
      rows(supabase.from('refunds').select('amount_minor,status,created_at').eq('status', 'succeeded').gte('created_at', isoDaysAgo(days)).limit(10000)),
    ]);
    const paid = txs.filter((tx) => PAID.includes(tx.status));
    const settlements = [];
    const STL_STATUS = { paid: 'settled', processing: 'processing', scheduled: 'pending', failed: 'discrepancy', on_hold: 'discrepancy' };
    settlementRows.forEach((row) => {
      const payable = major(row.net_minor);
      settlements.push({
        id: row.settlement_ref, merchantId: row.merchant_id, merchantName: names.get(row.merchant_id) || '—',
        providerId: '', providerName: 'All providers',
        period: row.period_end, processedVolume: major(row.gross_minor), platformFee: major(row.fee_minor), providerFee: 0,
        refundAmount: major(row.refund_minor), payableAmount: payable, status: STL_STATUS[row.status] || 'pending',
        expectedAmount: payable, settledAmount: row.status === 'paid' ? payable : 0,
        discrepancyReason: row.status === 'failed' ? 'Settlement payout failed; review the payout account and retry.' : row.status === 'on_hold' ? 'Settlement is on hold pending review.' : '',
      });
    });
    // Paid transactions not yet attached to a settlement → pending payables per merchant × provider × day.
    const groups = new Map();
    paid.filter((tx) => !tx.settlement_id).forEach((tx) => {
      const period = dayKey(tx.created_at);
      const key = `${tx.merchant_id}|${tx.provider_id || 0}|${period}`;
      const g = groups.get(key) || { merchantId: tx.merchant_id, providerId: tx.provider_id, period, gross: 0, fee: 0, providerFee: 0, refund: 0, count: 0 };
      const amount = Number(tx.amount_minor);
      const fee = Number(tx.fee_minor || 0);
      g.gross += amount;
      g.providerFee += Math.min(fee, providerFeeEstimate(providers.get(tx.provider_id), amount));
      g.fee += fee;
      g.refund += Number(tx.refunded_minor || 0);
      g.count += 1;
      groups.set(key, g);
    });
    groups.forEach((g) => {
      const provider = providers.get(g.providerId);
      const payable = major(g.gross - g.fee - g.refund);
      settlements.push({
        id: `PND-${g.period.replace(/-/g, '')}-${String(g.merchantId).slice(0, 4).toUpperCase()}-${g.providerId || 0}`,
        merchantId: g.merchantId, merchantName: names.get(g.merchantId) || '—',
        providerId: g.providerId ? String(g.providerId) : '', providerName: provider?.name || 'Not selected',
        period: g.period, processedVolume: major(g.gross), platformFee: major(g.fee - g.providerFee), providerFee: major(g.providerFee),
        refundAmount: major(g.refund), payableAmount: payable, status: 'pending', expectedAmount: payable, settledAmount: 0, discrepancyReason: '',
        transactionCount: g.count,
      });
    });
    const totalFee = paid.reduce((sum, tx) => sum + Number(tx.fee_minor || 0), 0);
    const providerFees = paid.reduce((sum, tx) => sum + Math.min(Number(tx.fee_minor || 0), providerFeeEstimate(providers.get(tx.provider_id), Number(tx.amount_minor))), 0);
    const gross = paid.reduce((sum, tx) => sum + Number(tx.amount_minor), 0);
    const refundTotal = refunds.reduce((sum, refund) => sum + Number(refund.amount_minor), 0);
    const summary = {
      processedVolume: major(gross),
      platformFees: major(totalFee - providerFees),
      providerFees: major(providerFees),
      merchantPayables: major(gross - totalFee - refundTotal),
      refundAmount: major(refundTotal),
      pendingSettlementAmount: Math.round(settlements.filter((row) => row.status === 'pending' || row.status === 'processing').reduce((sum, row) => sum + row.payableAmount, 0) * 100) / 100,
    };
    const filtered = settlements.filter((row) => (!filters.status || filters.status === 'all' || row.status === filters.status)
      && (!filters.providerId || row.providerId === String(filters.providerId))
      && (!filters.merchantId || row.merchantId === filters.merchantId)
      && (!filters.discrepanciesOnly || row.status === 'discrepancy'))
      .sort((a, b) => b.period.localeCompare(a.period) || b.processedVolume - a.processedVolume);
    return { summary, settlements: filtered };
  },

  /* ----- reconciliation ----- */
  async getReconciliationData(filters = {}) {
    const [batches, providers] = await Promise.all([reconciliationBatches(), providerRecords()]);
    const selectedBatch = batches.find((batch) => batch.id === (filters.batchId || batches[0]?.id)) || null;
    const query = clean(filters.q).toLowerCase();
    const rowsOut = selectedBatch ? selectedBatch.rows.filter((row) => (!filters.exceptionType || filters.exceptionType === 'all' || row.exceptionType === filters.exceptionType)
      && (!filters.reviewStatus || filters.reviewStatus === 'all' || row.reviewStatus === filters.reviewStatus)
      && (!query || [row.id, row.providerReference, row.transactionId, row.internalTransaction?.reference].some((value) => String(value || '').toLowerCase().includes(query)))) : [];
    const summary = batches.reduce((result, batch) => {
      result.batches += 1;
      result.providerRecords += batch.recordCount;
      result.matched += batch.matchedCount;
      result.exceptions += batch.exceptionCount;
      result.pendingReview += batch.pendingReviewCount;
      return result;
    }, { batches: 0, providerRecords: 0, matched: 0, exceptions: 0, pendingReview: 0 });
    return { batches, selectedBatch, rows: rowsOut, summary, providers };
  },
  async importReconciliationStatement(providerId, file, records) {
    const provider = (await providerRecords()).find((item) => item.id === String(providerId));
    if (!provider) throw new Error('Choose a valid payment provider');
    if (!Array.isArray(records) || !records.length) throw new Error('The statement contains no transaction records');
    if (records.length > 5000) throw new Error('A statement can contain at most 5,000 records');
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    const batch = {
      id: `REC-${stamp}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      providerId: provider.id, providerName: provider.name, filename: String(file?.name || 'provider-statement.csv').slice(0, 120),
      importedAt: nowIso(),
      records: records.map((record) => ({
        providerReference: clean(record.providerReference), transactionId: clean(record.transactionId),
        amount: Number(record.amount), currency: clean(record.currency) || 'BDT', status: clean(record.status) || 'settled', settledAt: clean(record.settledAt),
      })),
      reviews: {},
    };
    await putSetting(`reconciliation.batch.${batch.id}`, batch, `Provider statement imported for reconciliation (${provider.name})`);
    const built = await saveBatchSummary(batch.id);
    await recordAudit({
      action: 'reconciliation.statement.imported', label: `Imported ${records.length} ${provider.name} statement records`, category: 'reconciliation',
      entityType: 'reconciliation_batch', entityId: batch.id, target: `${batch.id} · ${provider.name}`,
      changes: [{ field: 'status', previousValue: null, updatedValue: built?.status || 'processing' }],
    });
    return built;
  },
  async reviewReconciliationRecord(batchId, recordId, note = '') {
    const raw = await getSetting(`reconciliation.batch.${batchId}`);
    if (!raw) throw new Error(`Reconciliation batch not found: ${batchId}`);
    const built = (await reconciliationBatches()).find((batch) => batch.id === batchId);
    const row = built?.rows.find((item) => item.id === recordId);
    if (!row) throw new Error(`Reconciliation record not found: ${recordId}`);
    if (row.exceptionType === 'matched') throw new Error('Matched records do not require exception review');
    const ctx = await adminContext();
    raw.reviews = { ...(raw.reviews || {}), [recordId]: { at: nowIso(), actor: ctx.name, note: clean(note) } };
    await putSetting(`reconciliation.batch.${batchId}`, raw, 'Provider statement imported for reconciliation');
    const batch = await saveBatchSummary(batchId);
    await recordAudit({
      action: 'reconciliation.exception.reviewed', label: 'Reviewed reconciliation exception', category: 'reconciliation',
      entityType: 'reconciliation_batch', entityId: batchId, target: `${recordId} · ${batchId}`,
      changes: [{ field: 'reviewStatus', previousValue: 'pending', updatedValue: 'reviewed' }],
    });
    return { ...(batch?.rows.find((item) => item.id === recordId) || row), batch };
  },

  /* ----- refunds ----- */
  async getRefunds(filters = {}) {
    const query = clean(filters.q).toLowerCase();
    return (await refundRecords()).filter((refund) => (!filters.status || filters.status === 'all' || refund.status === filters.status)
      && (!filters.disputeStatus || filters.disputeStatus === 'all' || refund.dispute.status === filters.disputeStatus)
      && (!query || [refund.id, refund.transactionId, refund.merchantName, refund.customer].some((value) => String(value).toLowerCase().includes(query))));
  },
  async getRefundAudit(limit = 50) {
    const refunds = await refundRecords();
    return refunds.flatMap((refund) => refund.history.map((entry, index) => ({
      id: `${refund.id}-${index}`, refundId: refund.id, transactionId: refund.transactionId,
      at: entry.at, actor: entry.actor, action: entry.action, note: entry.note,
    }))).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, limit);
  },
  async updateRefund(id, action, note = '') {
    const current = await reloadRefund(id);
    const transitions = {
      approve: { from: ['requested'], label: 'Refund approved' },
      reject: { from: ['requested'], to: 'rejected', label: 'Refund rejected' },
      process: { from: ['approved', 'failed'], to: 'processing', label: 'Refund processing' },
      complete: { from: ['processing'], to: 'succeeded', label: 'Refund completed' },
      fail: { from: ['processing'], to: 'failed', label: 'Refund failed' },
    };
    const transition = transitions[action];
    if (!transition || !transition.from.includes(current.status)) throw new Error('This refund action is not available for its current status');
    const cleanNote = clean(note);
    if (action === 'reject' && !cleanNote) throw new Error('Add a reason before rejecting a refund');
    if (transition.to) {
      const update = { status: transition.to };
      if (action === 'complete') update.processed_at = nowIso();
      if (action === 'fail' || action === 'reject') update.failure_message = cleanNote || transition.label;
      if (action === 'process') update.failure_message = null;
      await one(supabase.from('refunds').update(update).eq('id', current.uuid));
      if (action === 'complete') await syncTransactionRefundTotals(current.transactionUuid);
    }
    await recordAudit({
      action: `refund.decision.${action}`, label: transition.label, category: 'refund', merchantId: current.merchantId,
      entityType: 'refund', entityId: current.uuid, target: `${current.id} · ${current.transactionId}`,
      note: cleanNote || (action === 'process' ? 'Refund submitted for provider processing.' : transition.label),
      changes: [{ field: 'status', previousValue: current.status, updatedValue: action === 'approve' ? 'approved' : { rejected: 'rejected', processing: 'processing', succeeded: 'completed', failed: 'failed' }[transition.to] }],
    });
    invalidate('tx:', 'refunds');
    return reloadRefund(id);
  },
  async addRefundNote(id, note) {
    const text = clean(note);
    if (!text) throw new Error('Investigation note cannot be empty');
    const current = await reloadRefund(id);
    await recordAudit({
      action: 'refund.investigation.note_added', label: 'Investigation note added', category: 'refund', merchantId: current.merchantId,
      entityType: 'refund', entityId: current.uuid, target: `${current.id} · ${current.transactionId}`, note: text,
    });
    return reloadRefund(id);
  },
  async updateRefundDispute(id, status, note = '') {
    if (!['open', 'under_review', 'resolved', 'none'].includes(status)) throw new Error('Invalid dispute status');
    const current = await reloadRefund(id);
    const text = clean(note);
    if (status !== 'none' && !text && !current.dispute.reason) throw new Error('Add an investigation note for this dispute');
    const label = `Dispute ${status.replace('_', ' ')}`;
    await recordAudit({
      action: `refund.dispute.${status}`, label, category: 'refund', merchantId: current.merchantId,
      entityType: 'refund', entityId: current.uuid, target: `${current.id} · ${current.transactionId}`,
      note: text || current.dispute.reason || label,
      changes: [{ field: 'disputeStatus', previousValue: current.dispute.status, updatedValue: status }],
    });
    return reloadRefund(id);
  },

  /* ----- transactions ----- */
  async getTransactions(filters = {}) {
    let query = supabase.from('transactions').select(TX_SELECT).order('created_at', { ascending: false }).limit(1000);
    if (clean(filters.id)) query = query.ilike('public_id', like(filters.id));
    if (filters.merchantId) query = query.eq('merchant_id', filters.merchantId);
    if (filters.providerId) query = query.eq('provider_id', Number(filters.providerId));
    if (filters.status && filters.status !== 'all' && UI_TO_DB_STATUS[filters.status]) query = query.in('status', UI_TO_DB_STATUS[filters.status]);
    if (filters.from) query = query.gte('created_at', dayStartIso(filters.from));
    if (filters.to) query = query.lt('created_at', new Date(Date.parse(dayStartIso(filters.to)) + DAY).toISOString());
    if (filters.amountMin !== '' && filters.amountMin != null) query = query.gte('amount_minor', toMinor(filters.amountMin));
    if (filters.amountMax !== '' && filters.amountMax != null) query = query.lte('amount_minor', toMinor(filters.amountMax));
    let list = (await rows(query)).map(mapTransaction);
    if (filters.duplicatesOnly) {
      const counts = list.reduce((map, tx) => {
        if (tx.reference === '—') return map;
        const key = `${tx.merchantId}|${tx.reference}|${tx.amount}`;
        map.set(key, (map.get(key) || 0) + 1);
        return map;
      }, new Map());
      list = list.filter((tx) => tx.reference !== '—' && counts.get(`${tx.merchantId}|${tx.reference}|${tx.amount}`) > 1);
    }
    return list;
  },
  async getTransaction(id) {
    const tx = await one(supabase.from('transactions').select(TX_SELECT).eq('public_id', id).maybeSingle());
    if (!tx) throw new Error(`Transaction not found: ${id}`);
    const [events, attempts, providers] = await Promise.all([
      rows(supabase.from('transaction_events').select('event_type,from_status,to_status,source,payload,created_at').eq('transaction_id', tx.id).order('created_at')),
      rows(supabase.from('payment_attempts').select('id,provider_id,status,redirect_url,failure_code,failure_message,provider_response,verified_at,created_at,updated_at').eq('transaction_id', tx.id).order('created_at')),
      providerMap(),
    ]);
    const dto = mapTransaction(tx);
    const history = events.map((event) => ({
      status: event.event_type === 'payment.created' ? 'created' : event.to_status ? uiTxStatus(event.to_status) : event.event_type,
      at: event.created_at,
      note: EVENT_NOTES[event.event_type] || `${event.event_type.replace(/[._]/g, ' ')}${event.source ? ` · ${event.source}` : ''}`,
    }));
    if (!history.length) {
      history.push({ status: 'created', at: tx.created_at, note: 'Payment request received' });
      if (tx.paid_at) history.push({ status: 'successful', at: tx.paid_at, note: 'Provider confirmed payment' });
      if (tx.failed_at) history.push({ status: 'failed', at: tx.failed_at, note: tx.failure_message || 'Payment failed' });
    }
    const ATTEMPT_LABEL = { created: 'Created', redirected: 'Redirected to provider', verifying: 'Verifying', succeeded: 'Succeeded', failed: 'Declined', cancelled: 'Cancelled', error: 'Error' };
    dto.history = history;
    dto.investigation = attempts.length ? {
      initiatedAt: tx.created_at,
      selectedProvider: dto.providerName,
      retryAttempts: Math.max(attempts.length - 1, 0),
      apiAttempts: attempts.map((attempt, index) => {
        const http = attempt.provider_response?.http_status || attempt.provider_response?.status_code;
        const end = attempt.verified_at || (['failed', 'cancelled', 'error', 'succeeded'].includes(attempt.status) ? attempt.updated_at : null);
        const latency = end ? new Date(end) - new Date(attempt.created_at) : NaN;
        return {
          attempt: index + 1,
          at: attempt.created_at,
          requestStatus: `${providers.get(attempt.provider_id)?.name || 'Provider'} · ${attempt.redirect_url ? 'Redirect issued' : 'Sent'}`,
          requestHttpStatus: http ? String(http) : 'Not recorded',
          responseStatus: `${ATTEMPT_LABEL[attempt.status] || attempt.status}${attempt.failure_message ? ` · ${attempt.failure_message}` : ''}`,
          responseHttpStatus: http ? String(http) : 'Not recorded',
          latencyMs: Number.isFinite(latency) && latency >= 0 ? latency : null,
        };
      }),
    } : undefined;
    return dto;
  },

  /* ----- merchants ----- */
  async getMerchantStats() {
    const list = await merchantRows();
    return {
      total: list.length,
      active: list.filter((merchant) => merchant.status === 'active').length,
      suspended: list.filter((merchant) => merchant.status === 'suspended').length,
      pending: list.filter((merchant) => merchant.status === 'pending').length,
    };
  },
  async getMerchants(filters = {}) {
    const query = clean(filters.q).toLowerCase();
    return (await merchantRecords()).filter((merchant) => (!filters.status || filters.status === 'all' || merchant.status === filters.status)
      && (!query || [merchant.name, merchant.owner, merchant.email, merchant.id, merchant.code].some((value) => String(value).toLowerCase().includes(query))));
  },
  async getMerchant(id) {
    const merchant = (await merchantRecords()).find((item) => item.id === id);
    if (!merchant) throw new Error(`Merchant not found: ${id}`);
    const recent = await rows(supabase.from('transactions').select('public_id,created_at,amount_minor,status,payment_providers(name),payment_methods(name)')
      .eq('merchant_id', id).order('created_at', { ascending: false }).limit(5));
    return {
      ...merchant,
      transactions: recent.map((tx) => ({ id: tx.public_id, date: tx.created_at, amount: major(tx.amount_minor), method: tx.payment_providers?.name || tx.payment_methods?.name || '—', status: uiTxStatus(tx.status) })),
    };
  },
  async updateMerchant(id, changes) {
    const before = await DataService.getMerchant(id);
    const ctx = await adminContext();
    const update = {};
    if (changes.applicationStatus === 'approved') Object.assign(update, { status: 'active', approved_by: ctx.userId, approved_at: nowIso(), suspended_at: null, suspended_reason: null });
    else if (changes.applicationStatus === 'rejected') Object.assign(update, { status: 'closed' });
    else if (changes.status === 'suspended') Object.assign(update, { status: 'suspended', suspended_at: nowIso(), suspended_reason: 'Suspended by platform admin' });
    else if (changes.status === 'active') Object.assign(update, { status: 'active', suspended_at: null, suspended_reason: null });
    if (changes.verificationStatus === 'verified') Object.assign(update, { kyc_status: 'verified', kyc_verified_at: nowIso() });
    if (Object.keys(update).length) await one(supabase.from('merchants').update(update).eq('id', id));
    if (changes.transactionLimit !== undefined || changes.dailyLimit !== undefined || changes.permissions !== undefined) {
      const current = (await getSetting(`merchant_policy.${id}`, {})) || {};
      const next = { ...current };
      if (changes.transactionLimit !== undefined) next.transactionLimit = changes.transactionLimit;
      if (changes.dailyLimit !== undefined) next.dailyLimit = changes.dailyLimit;
      if (changes.permissions !== undefined) next.permissions = changes.permissions;
      await putSetting(`merchant_policy.${id}`, next, `Admin policy for merchant ${before.code}`);
    }
    invalidate('merchants');
    const after = await DataService.getMerchant(id);
    const field = Object.keys(changes)[0];
    const label = field === 'applicationStatus'
      ? `${changes.applicationStatus === 'approved' ? 'Approved' : 'Rejected'} merchant application: ${after.name}`
      : field === 'verificationStatus' ? `Verified business information: ${after.name}`
        : field === 'status' ? `${changes.status === 'suspended' ? 'Suspended' : 'Activated'} merchant: ${after.name}`
          : field === 'permissions' ? `Updated merchant permissions: ${after.name}`
            : `Updated merchant transaction limits: ${after.name}`;
    await recordAudit({
      action: field === 'applicationStatus' ? `merchant.application.${changes.applicationStatus}` : field === 'status' ? `merchant.account.${changes.status}` : 'merchant.configuration.updated',
      label, category: 'merchant', merchantId: id, entityType: 'merchant', entityId: id, target: `${after.name} · ${after.code}`,
      changes: diffChanges(before, after, Object.keys(changes)),
    });
    return after;
  },

  /* ----- admin users ----- */
  getAdminAccessOptions() { return accessOptions(); },
  async getAdminUsers(filters = {}) {
    const query = clean(filters.q).toLowerCase();
    return (await adminRecords()).filter((admin) => (!filters.status || filters.status === 'all' || admin.status === filters.status)
      && (!query || [admin.name, admin.email, admin.role, admin.id].some((value) => String(value).toLowerCase().includes(query))))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
  async getAdminUser(id) {
    const admin = (await adminRecords()).find((item) => item.id === id);
    if (!admin) throw new Error(`Admin user not found: ${id}`);
    const ctx = await adminContext();
    if (admin.id === ctx.userId) admin.twoFactorEnabled = await myTwoFactorEnrolled() || admin.twoFactorEnabled;
    return admin;
  },
  async getMyAdminProfile() {
    const ctx = await adminContext();
    try {
      return await DataService.getAdminUser(ctx.userId);
    } catch {
      const options = await accessOptions();
      return mapAdmin(ctx.row, {}, [], options);
    }
  },
  async updateMyAdminProfile(changes) {
    const ctx = await adminContext();
    const name = clean(changes.name);
    const email = clean(changes.email).toLowerCase();
    const jobTitle = clean(changes.jobTitle);
    const phone = clean(changes.phone);
    if (!name || name.length > 100) throw new Error('Enter a name between 1 and 100 characters');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new Error('Enter a valid work email address');
    if (jobTitle.length > 80) throw new Error('Job title must be 80 characters or fewer');
    if (phone && !/^[+()\d .-]{7,24}$/.test(phone)) throw new Error('Enter a valid phone number');
    const update = { full_name: name, job_title: jobTitle || null, phone: phone ? phone.replace(/[^\d+]/g, '') : null };
    if (changes.avatarDataUrl !== undefined) {
      if (changes.avatarDataUrl) {
        const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(changes.avatarDataUrl);
        if (!match || Math.floor(match[2].length * 3 / 4) > 2 * 1024 * 1024) throw new Error('Profile picture must be a JPEG, PNG, or WebP image no larger than 2 MB');
      }
      update.avatar_url = changes.avatarDataUrl || null;
    }
    const { error } = await supabase.from('profiles').update(update).eq('id', ctx.userId);
    if (error) throw new Error(/duplicate|unique/i.test(error.message) ? 'Another account already uses this phone number' : fail(error).message);
    let emailNote = '';
    if (email !== String(ctx.email).toLowerCase()) {
      const { error: authError } = await supabase.auth.updateUser({ email });
      if (authError) throw new Error(authError.message);
      emailNote = 'Check both inboxes to confirm the new email address.';
    }
    await recordAudit({ action: 'admin.profile.updated', label: 'Updated own admin profile', category: 'admin', entityType: 'admin', entityId: ctx.userId, target: `${name} · ${email}` });
    contextPromise = null;
    invalidate('admins');
    const profile = await DataService.getMyAdminProfile();
    return emailNote ? { ...profile, notice: emailNote } : profile;
  },
  async createAdminUser(input) {
    const name = clean(input.name);
    const email = clean(input.email).toLowerCase();
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a name and a valid email address');
    const options = await accessOptions();
    const role = options.roleRows.find((item) => item.display_name === input.role);
    if (!role) throw new Error('Select a valid admin role');
    const allowedIpRanges = [...new Set((input.allowedIpRanges || []).map(clean).filter(Boolean))];
    if (allowedIpRanges.some((range) => !validIpRange(range))) throw new Error('One or more approved network ranges are invalid');
    if (input.requireApprovedNetwork && !allowedIpRanges.length) throw new Error('Add an approved network before requiring network restrictions');
    const profile = await one(supabase.from('profiles').select('id,full_name,email').eq('email', email).maybeSingle());
    if (!profile) throw new Error(`No Purpose Gateway account exists for ${email}. Ask them to sign up first (for example through the Merchant Dashboard), then add them here.`);
    const existing = await one(supabase.from('admin_users').select('profile_id,deleted_at').eq('profile_id', profile.id).maybeSingle());
    if (existing && !existing.deleted_at) throw new Error('An admin account already exists for this email');
    if (existing) await one(supabase.from('admin_users').update({ role_id: role.id, status: 'invited', deleted_at: null }).eq('profile_id', profile.id));
    else await one(supabase.from('admin_users').insert({ profile_id: profile.id, role_id: role.id, status: 'invited' }));
    if (!profile.full_name) await one(supabase.from('profiles').update({ full_name: name }).eq('id', profile.id));
    await putSetting(`admin_access.${profile.id}`, { twoFactorRequired: Boolean(input.twoFactorRequired), requireApprovedNetwork: Boolean(input.requireApprovedNetwork), allowedIpRanges }, 'Admin access restrictions');
    await recordAudit({
      action: 'admin.account.invited', label: `Invited admin account: ${email}`, category: 'admin', entityType: 'admin', entityId: profile.id, target: `${name} · ${email}`,
      changes: [
        { field: 'status', previousValue: null, updatedValue: 'inactive · invitation pending' },
        { field: 'role', previousValue: null, updatedValue: role.display_name },
        { field: 'twoFactorRequired', previousValue: null, updatedValue: Boolean(input.twoFactorRequired) },
      ],
    });
    invalidate('admins');
    return DataService.getAdminUser(profile.id);
  },
  async updateAdminUser(id, changes) {
    const ctx = await adminContext();
    const admin = await DataService.getAdminUser(id);
    const all = await adminRecords();
    const options = await accessOptions();
    if (id === ctx.userId && changes.status === 'inactive') throw new Error('You cannot deactivate your own account');
    if (changes.status && !['active', 'inactive'].includes(changes.status)) throw new Error('Select a valid admin account status');
    if (changes.name !== undefined && !clean(changes.name)) throw new Error('Admin name cannot be empty');
    const role = changes.role ? options.roleRows.find((item) => item.display_name === changes.role) : null;
    if (changes.role && !role) throw new Error('Select a valid admin role');
    if (changes.email && clean(changes.email).toLowerCase() !== admin.email.toLowerCase()) throw new Error('An admin’s email address is managed by their own sign-in account and cannot be changed here');
    let ranges = admin.allowedIpRanges;
    if (changes.allowedIpRanges !== undefined) {
      ranges = [...new Set(changes.allowedIpRanges.map(clean).filter(Boolean))];
      if (ranges.some((range) => !validIpRange(range))) throw new Error('One or more approved network ranges are invalid');
    }
    if (changes.requireApprovedNetwork === true && !ranges.length) throw new Error('Add an approved network before requiring network restrictions');
    const losesSuperAdmin = admin.status === 'active' && admin.roleName === 'super_admin'
      && (changes.status === 'inactive' || (role && role.name !== 'super_admin'));
    const activeSupers = all.filter((item) => item.status === 'active' && item.roleName === 'super_admin');
    if (losesSuperAdmin && activeSupers.length <= 1) throw new Error('Keep at least one active Super Admin');

    const update = {};
    if (changes.status) update.status = changes.status === 'active' ? 'active' : 'disabled';
    if (role) update.role_id = role.id;
    if (Object.keys(update).length) await one(supabase.from('admin_users').update(update).eq('profile_id', id));
    if (changes.name !== undefined && clean(changes.name) !== admin.name) await one(supabase.from('profiles').update({ full_name: clean(changes.name) }).eq('id', id));
    if (changes.allowedIpRanges !== undefined || changes.requireApprovedNetwork !== undefined || changes.twoFactorEnabled !== undefined) {
      const current = (await getSetting(`admin_access.${id}`, {})) || {};
      await putSetting(`admin_access.${id}`, {
        ...current,
        allowedIpRanges: ranges,
        ...(changes.requireApprovedNetwork !== undefined ? { requireApprovedNetwork: Boolean(changes.requireApprovedNetwork) } : {}),
        ...(changes.twoFactorEnabled !== undefined ? { twoFactorEnabled: Boolean(changes.twoFactorEnabled) } : {}),
      }, 'Admin access restrictions');
    }
    invalidate('admins');
    const after = await DataService.getAdminUser(id);
    const fields = Object.keys(changes).filter((field) => field !== 'permissions' && field !== 'email');
    const label = fields.includes('status')
      ? `${after.status === 'active' ? 'Activated' : 'Deactivated'} admin account: ${after.email}`
      : `Updated admin access and profile: ${after.email}`;
    await recordAudit({
      action: fields.includes('status') ? `admin.account.${after.status}` : 'admin.access.updated', label, category: 'admin',
      entityType: 'admin', entityId: id, target: `${after.name} · ${after.email}`, changes: diffChanges(admin, after, fields),
    });
    return after;
  },

  /* ----- display settings ----- */
  async getAdminSettings() {
    const ctx = await adminContext();
    let local = {};
    try { local = JSON.parse(localStorage.getItem(LOCAL_PREFS_KEY) || '{}') || {}; } catch { local = {}; }
    const prefs = await one(supabase.from('user_preferences').select('timezone,default_usage_range').eq('profile_id', ctx.userId).maybeSingle());
    const settings = {
      ...DEFAULT_ADMIN_SETTINGS,
      ...(ADMIN_SETTINGS_OPTIONS.dateFormats.some((option) => option.value === local.dateFormat) ? { dateFormat: local.dateFormat } : {}),
      ...(prefs && ADMIN_SETTINGS_OPTIONS.timeZones.some((option) => option.value === prefs.timezone) ? { timeZone: prefs.timezone } : {}),
      ...(prefs && ADMIN_SETTINGS_OPTIONS.ranges.some((option) => option.value === prefs.default_usage_range) ? { defaultRange: prefs.default_usage_range } : {}),
    };
    return { settings, options: ADMIN_SETTINGS_OPTIONS };
  },
  async saveAdminSettings(changes) {
    if (!ADMIN_SETTINGS_OPTIONS.timeZones.some((option) => option.value === changes.timeZone)
      || !ADMIN_SETTINGS_OPTIONS.dateFormats.some((option) => option.value === changes.dateFormat)
      || !ADMIN_SETTINGS_OPTIONS.ranges.some((option) => option.value === changes.defaultRange)) {
      throw new Error('Choose a supported time zone, date format, and dashboard range');
    }
    const ctx = await adminContext();
    await one(supabase.from('user_preferences').upsert({ profile_id: ctx.userId, timezone: changes.timeZone, default_usage_range: changes.defaultRange, updated_at: nowIso() }));
    try { localStorage.setItem(LOCAL_PREFS_KEY, JSON.stringify({ dateFormat: changes.dateFormat })); } catch { /* ignore */ }
    return DataService.getAdminSettings();
  },

  /* ----- risk ----- */
  async getRiskAlerts(filters = {}) {
    const query = clean(filters.q).toLowerCase();
    return (await riskRecords()).filter((alert) => (!filters.status || filters.status === 'all' || alert.status === filters.status)
      && (!filters.severity || filters.severity === 'all' || alert.severity === filters.severity)
      && (!filters.type || filters.type === 'all' || alert.type === filters.type)
      && (!query || [alert.id, alert.title, alert.merchantName, alert.transactionId, alert.summary].some((value) => String(value || '').toLowerCase().includes(query))));
  },
  async updateRiskAlert(id, status, note = '') {
    const alert = (await riskRecords()).find((item) => item.id === id);
    if (!alert) throw new Error(`Risk alert not found: ${id}`);
    if (!['investigating', 'resolved', 'dismissed'].includes(status)) throw new Error('Invalid risk alert status');
    const allowed = { open: ['investigating', 'resolved', 'dismissed'], investigating: ['resolved', 'dismissed'] };
    if (!allowed[alert.status]?.includes(status)) throw new Error('This risk alert action is not available for its current status');
    const cleanNote = clean(note);
    if (status === 'dismissed' && !cleanNote) throw new Error('Add a reason before dismissing this alert');
    const ctx = await adminContext();
    const update = { status };
    if (status === 'investigating') update.assigned_to = ctx.userId;
    if (status === 'resolved' || status === 'dismissed') Object.assign(update, { resolved_by: ctx.userId, resolved_at: nowIso(), resolution_note: cleanNote || null });
    await one(supabase.from('risk_alerts').update(update).eq('id', alert.uuid));
    await recordAudit({
      action: `risk.alert.${status}`, label: `Risk alert ${status}`, category: 'security', merchantId: alert.merchantId || null,
      entityType: 'risk_alert', entityId: alert.uuid, target: `${id} · ${alert.title}`, note: cleanNote,
      changes: [{ field: 'status', previousValue: alert.status, updatedValue: status }],
      extra: { previousStatus: alert.status, status },
    });
    invalidate('risk');
    const updated = (await riskRecords()).find((item) => item.id === id);
    return { ...updated, previousStatus: alert.status };
  },
  async getRiskSummary() {
    const active = (await riskRecords()).filter((alert) => alert.status === 'open' || alert.status === 'investigating');
    const rank = { critical: 0, high: 1, medium: 2, low: 3 };
    const groups = active.reduce((result, alert) => {
      const group = result[alert.type] || { type: alert.type, label: RISK_TITLES[alert.type] || alert.title, count: 0, severity: alert.severity };
      group.count += 1;
      if (rank[alert.severity] < rank[group.severity]) group.severity = alert.severity;
      result[alert.type] = group;
      return result;
    }, {});
    return { openCount: active.length, byType: Object.values(groups) };
  },

  /* ----- system health ----- */
  async getSystemHealth(filters = {}) {
    const since = isoDaysAgo(1);
    const started = performance.now();
    const [logs, deliveries, services, providers, attempts, uptime] = await Promise.all([
      fetchAll(() => supabase.from('api_request_logs').select('id,request_id,method,path,status_code,latency_ms,error_code,created_at').gte('created_at', since).order('created_at', { ascending: false }), { max: 20000 }),
      rows(supabase.from('webhook_deliveries').select('id,event_type,status,attempt,response_status,duration_ms,error_message,target_url,next_retry_at,delivered_at,created_at').gte('created_at', isoDaysAgo(7)).order('created_at', { ascending: false }).limit(2000)),
      rows(supabase.from('system_services').select('id,code,name,description,status,last_heartbeat_at,updated_at').order('display_order')),
      providerRecords(),
      rows(supabase.from('payment_attempts').select('id,provider_id,status,failure_message,created_at').in('status', ['failed', 'error']).gte('created_at', since).order('created_at', { ascending: false }).limit(200)),
      rows(supabase.from('service_uptime_daily').select('service_id,uptime_percent,day').gte('day', dayKey(Date.now() - 30 * DAY))),
    ]);
    const dbRoundTripMs = Math.round(performance.now() - started);
    const latencies = logs.map((log) => Number(log.latency_ms)).filter(Number.isFinite).sort((a, b) => a - b);
    const avg = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;
    const p95 = latencies.length ? latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95))] : 0;
    const serverErrors = logs.filter((log) => Number(log.status_code) >= 500);
    const lastHour = logs.filter((log) => Date.now() - new Date(log.created_at) <= 3600000).length;
    const apiErrorRate = pct(serverErrors.length, logs.length);
    const api = {
      name: 'Core API', status: logs.length ? healthFromRate(apiErrorRate, avg) : 'green',
      uptime: logs.length ? round1(100 - apiErrorRate) : 100, averageResponseMs: avg, p95ResponseMs: p95,
      requestsPerMinute: round1(lastHour / 60), failedRequests24h: serverErrors.length, requests24h: logs.length,
    };
    const database = {
      name: 'Primary database', status: dbRoundTripMs > 3000 ? 'yellow' : 'green', uptime: 100,
      connections: null, connectionLimit: null, replicationLagMs: null, roundTripMs: dbRoundTripMs,
      detail: `Reachable · ${dbRoundTripMs} ms dashboard query round-trip`,
    };
    const day = deliveries.filter((delivery) => new Date(delivery.created_at) >= new Date(since));
    const delivered = day.filter((delivery) => delivery.status === 'succeeded');
    const failedDay = day.filter((delivery) => ['failed', 'abandoned'].includes(delivery.status));
    const pendingDeliveries = deliveries.filter((delivery) => ['pending', 'retrying'].includes(delivery.status));
    const deliveryRate = pct(delivered.length, delivered.length + failedDay.length) || (day.length ? 0 : 100);
    const durations = delivered.map((delivery) => Number(delivery.duration_ms)).filter(Number.isFinite);
    const webhook = {
      name: 'Webhook delivery', status: !day.length ? 'green' : deliveryRate >= 98 ? 'green' : deliveryRate >= 90 ? 'yellow' : 'red',
      deliveryRate, pending: pendingDeliveries.length, failed24h: failedDay.length,
      averageDeliveryMs: durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0,
    };
    const oldestPending = pendingDeliveries.reduce((oldest, delivery) => Math.min(oldest, new Date(delivery.created_at).getTime()), Date.now());
    const jobs = {
      name: 'Background jobs', status: pendingDeliveries.some((delivery) => delivery.status === 'retrying') ? 'yellow' : 'green',
      queued: pendingDeliveries.filter((delivery) => delivery.status === 'pending').length,
      running: pendingDeliveries.filter((delivery) => delivery.status === 'retrying').length,
      failed24h: failedDay.length,
      oldestQueuedMinutes: pendingDeliveries.length ? Math.round((Date.now() - oldestPending) / 60000) : 0,
    };
    const backgroundJobs = pendingDeliveries.slice(0, 10).map((delivery) => ({
      id: String(delivery.id).slice(0, 8), name: `Webhook ${delivery.event_type}`, queue: 'webhook-delivery',
      status: delivery.status === 'retrying' ? 'running' : 'queued', lastRunAt: delivery.created_at, durationMs: Number(delivery.duration_ms) || 0,
    }));
    const uptimeByService = uptime.reduce((map, row) => {
      const list = map.get(row.service_id) || [];
      list.push(Number(row.uptime_percent));
      map.set(row.service_id, list);
      return map;
    }, new Map());
    const servers = services.map((service) => {
      const values = uptimeByService.get(service.id) || [];
      return {
        id: service.code, name: service.name, status: SERVICE_HEALTH[service.status] || 'yellow',
        cpuPercent: null, memoryPercent: null, diskPercent: null,
        detail: `${service.status.replace(/_/g, ' ')}${values.length ? ` · ${round1(values.reduce((a, b) => a + b, 0) / values.length)}% uptime (30d)` : ''}${service.last_heartbeat_at ? ` · heartbeat ${new Date(service.last_heartbeat_at).toLocaleString('en-GB')}` : ''}`,
      };
    });
    const failedRequests = serverErrors.slice(0, 10).map((log) => ({
      id: log.request_id || String(log.id), at: log.created_at, method: log.method, route: log.path, statusCode: Number(log.status_code),
      durationMs: Number(log.latency_ms) || 0, requestId: log.request_id || String(log.id), message: log.error_code || 'Server error',
    }));
    const webhooks = deliveries.slice(0, 10).map((delivery) => ({
      id: String(delivery.id).slice(0, 8), event: delivery.event_type,
      destination: delivery.target_url ? (() => { try { return new URL(delivery.target_url).host; } catch { return 'merchant endpoint'; } })() : 'merchant endpoint',
      status: delivery.status === 'succeeded' ? 'delivered' : delivery.status, attempts: Number(delivery.attempt) || 1,
      durationMs: Number(delivery.duration_ms) || 0, updatedAt: delivery.delivered_at || delivery.created_at,
    }));
    const providerNames = new Map(providers.map((provider) => [provider.id, provider.name]));
    const errorLogs = [
      ...serverErrors.map((log) => ({ id: `API-${log.id}`, at: log.created_at, level: Number(log.status_code) >= 503 ? 'critical' : 'error', service: 'gateway-api', message: `${log.method} ${log.path} returned ${log.status_code}${log.error_code ? ` (${log.error_code})` : ''}`, requestId: log.request_id || String(log.id) })),
      ...logs.filter((log) => Number(log.status_code) >= 400 && Number(log.status_code) < 500).slice(0, 50).map((log) => ({ id: `API-${log.id}`, at: log.created_at, level: 'warning', service: 'gateway-api', message: `${log.method} ${log.path} returned ${log.status_code}${log.error_code ? ` (${log.error_code})` : ''}`, requestId: log.request_id || String(log.id) })),
      ...failedDay.map((delivery) => ({ id: `WH-${String(delivery.id).slice(0, 8)}`, at: delivery.created_at, level: delivery.status === 'abandoned' ? 'critical' : 'error', service: 'webhook-worker', message: `Webhook ${delivery.event_type} ${delivery.status}${delivery.error_message ? `: ${delivery.error_message}` : delivery.response_status ? ` (HTTP ${delivery.response_status})` : ''}`, requestId: String(delivery.id).slice(0, 8) })),
      ...attempts.map((attempt) => ({ id: `PA-${String(attempt.id).slice(0, 8)}`, at: attempt.created_at, level: attempt.status === 'error' ? 'error' : 'warning', service: `provider:${providerNames.get(String(attempt.provider_id)) || 'unknown'}`, message: `Payment attempt ${attempt.status}${attempt.failure_message ? `: ${attempt.failure_message}` : ''}`, requestId: String(attempt.id).slice(0, 8) })),
    ].sort((a, b) => new Date(b.at) - new Date(a.at));
    const query = clean(filters.q).toLowerCase();
    const filteredLogs = errorLogs.filter((log) => (!filters.level || filters.level === 'all' || log.level === filters.level)
      && (!query || [log.id, log.level, log.service, log.message, log.requestId].some((value) => String(value).toLowerCase().includes(query)))).slice(0, 100);
    const now = Date.now();
    const performanceSeries = Array.from({ length: 6 }, (_, i) => {
      const start = now - (6 - i) * 4 * 3600000;
      const bucket = logs.filter((log) => {
        const at = new Date(log.created_at).getTime();
        return at >= start && at < start + 4 * 3600000;
      });
      const bucketLatency = bucket.map((log) => Number(log.latency_ms)).filter(Number.isFinite);
      return {
        label: new Date(start + DHAKA_OFFSET).toISOString().slice(11, 16),
        responseMs: bucketLatency.length ? Math.round(bucketLatency.reduce((a, b) => a + b, 0) / bucketLatency.length) : 0,
        errorRate: pct(bucket.filter((log) => Number(log.status_code) >= 500).length, bucket.length),
        requestsPerMinute: round1(bucket.length / 240),
      };
    });
    const providerHealth = providers.filter((provider) => provider.isEnabled).map((provider) => ({
      id: provider.id, name: provider.name,
      status: provider.status === 'online' ? 'green' : provider.status === 'degraded' || provider.status === 'unknown' ? 'yellow' : 'red',
      uptime: provider.uptime ?? 0, averageResponseMs: provider.avgLatencyMs ?? 0,
      successRate: provider.successRate ?? 0, failureRate: provider.failureRate ?? 0,
    }));
    const severity = { green: 0, yellow: 1, red: 2 };
    const status = [api.status, database.status, webhook.status, jobs.status, ...servers.map((server) => server.status), ...providerHealth.filter((provider) => provider.status === 'red').map(() => 'yellow')]
      .reduce((worst, current) => (severity[current] > severity[worst] ? current : worst), 'green');
    return {
      api, database, webhook, jobs, backgroundJobs, servers, failedRequests, webhooks,
      errorLogs: filteredLogs, performance: performanceSeries, providers: providerHealth, status, capturedAt: nowIso(),
    };
  },

  /* ----- activity & audit ----- */
  async getRecentActivity(limit = 4) {
    const [txs, merchants, refunds, alerts, audits] = await Promise.all([
      rows(supabase.from('transactions').select('public_id,status,amount_minor,created_at,customers(full_name),payment_providers(name),merchants(business_name)').order('created_at', { ascending: false }).limit(limit)),
      rows(supabase.from('merchants').select('id,business_name,status,created_at').is('deleted_at', null).order('created_at', { ascending: false }).limit(limit)),
      rows(supabase.from('refunds').select('public_id,status,amount_minor,created_at,transactions(public_id,payment_providers(name))').order('created_at', { ascending: false }).limit(limit)),
      rows(supabase.from('risk_alerts').select('alert_ref,title,amount_minor,created_at').order('created_at', { ascending: false }).limit(limit)),
      rows(supabase.from('audit_logs').select('id,action,action_label,actor_name,entity_type,created_at').eq('actor_type', 'admin').in('entity_type', ['provider', 'routing']).order('created_at', { ascending: false }).limit(limit)),
    ]);
    const fmt = (minor) => `৳ ${major(minor).toLocaleString('en-IN')}`;
    return [
      ...txs.map((tx) => ({ id: `tx-${tx.public_id}`, kind: 'transaction', title: `${PAID.includes(tx.status) ? 'Payment received' : FAILED.includes(tx.status) ? 'Payment failed' : 'Payment started'}${tx.customers?.full_name ? ` from ${tx.customers.full_name}` : ''} · ${tx.merchants?.business_name || ''}`, meta: `${fmt(tx.amount_minor)}${tx.payment_providers?.name ? ` via ${tx.payment_providers.name}` : ''}`, status: PAID.includes(tx.status) ? 'success' : FAILED.includes(tx.status) ? 'flagged' : 'updated', createdAt: tx.created_at })),
      ...merchants.map((merchant) => ({ id: `m-${merchant.id}`, kind: 'merchant', title: `New merchant registered: ${merchant.business_name}`, meta: merchant.status === 'pending' ? 'Awaiting approval' : '', status: 'active', createdAt: merchant.created_at })),
      ...refunds.map((refund) => ({ id: `rf-${refund.public_id}`, kind: 'refund', title: `Refund ${refund.status === 'succeeded' ? 'completed' : refund.status} for ${refund.transactions?.public_id || refund.public_id}`, meta: `${fmt(refund.amount_minor)}${refund.transactions?.payment_providers?.name ? ` via ${refund.transactions.payment_providers.name}` : ''}`, status: refund.status === 'succeeded' ? 'success' : refund.status === 'failed' ? 'flagged' : 'updated', createdAt: refund.created_at })),
      ...alerts.map((alert) => ({ id: `ra-${alert.alert_ref}`, kind: 'risk', title: `Risk alert: ${alert.title}`, meta: alert.amount_minor ? fmt(alert.amount_minor) : '', status: 'flagged', createdAt: alert.created_at })),
      ...audits.map((row) => ({ id: `au-${row.id}`, kind: row.entity_type === 'routing' ? 'routing' : 'provider', title: row.action_label || row.action, meta: row.actor_name ? `by ${row.actor_name}` : '', status: 'updated', createdAt: row.created_at })),
    ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, limit);
  },
  async getAuditLogs(limit = 4) {
    return cached(`audit:${limit}`, 5000, async () => (await rows(supabase.from('audit_logs').select(AUDIT_SELECT).order('created_at', { ascending: false }).limit(limit))).map(mapAudit));
  },
  async getSecurityAuditLogs(filters = {}) {
    let query = supabase.from('audit_logs').select(AUDIT_SELECT).order('created_at', { ascending: false }).limit(1000);
    if (filters.from) query = query.gte('created_at', dayStartIso(filters.from));
    if (filters.to) query = query.lt('created_at', new Date(Date.parse(dayStartIso(filters.to)) + DAY).toISOString());
    const q = clean(filters.q).toLowerCase();
    const logs = (await rows(query)).map(mapAudit).filter((entry) => (!filters.category || filters.category === 'all' || entry.category === filters.category)
      && (!filters.outcome || filters.outcome === 'all' || entry.outcome === filters.outcome)
      && (!q || [entry.id, entry.eventType, entry.category, entry.action, entry.actorName, entry.actorId, entry.target, entry.ipAddress].some((value) => String(value || '').toLowerCase().includes(q))));
    const summary = logs.reduce((result, entry) => {
      result.total += 1;
      if (entry.outcome === 'failure') result.failed += 1;
      if (entry.category === 'authentication') result.authEvents += 1;
      if (entry.category === 'admin') result.adminChanges += 1;
      return result;
    }, { total: 0, failed: 0, authEvents: 0, adminChanges: 0 });
    return { logs, summary, total: logs.length };
  },
  /** Records sign-in / sign-out for the signed-in admin (shown in login history and the audit log). */
  async recordAdminAuthEvent(eventType) {
    const events = { login: ['auth.login', 'Admin signed in'], logout: ['auth.logout', 'Admin signed out'] };
    const event = events[eventType];
    if (!event) throw new Error('Unsupported admin authentication event');
    const ctx = await adminContext();
    let aal2 = false;
    try { aal2 = (await supabase.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel === 'aal2'; } catch { aal2 = false; }
    await recordAudit({
      action: event[0], label: event[1], category: 'authentication', entityType: 'admin_session', entityId: ctx.userId, target: 'Admin session',
      extra: { device: deviceLabel(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone, aal2 },
    });
    if (eventType === 'login') {
      try { await supabase.from('profiles').update({ last_login_at: nowIso() }).eq('id', ctx.userId); } catch { /* non-critical */ }
    }
    return { ok: true };
  },

  /* ----- notifications & alert preferences ----- */
  getNotifications() { return cached('notifications', 5000, buildNotifications); },
  async getAlertPreferences() {
    return { preferences: await alertPreferences(), rules: ALERT_PREFERENCE_RULES };
  },
  async saveAlertPreferences(preferences) {
    const keys = Object.keys(ALERT_PREFERENCE_RULES);
    if (!preferences || keys.some((key) => !preferences[key]) || Object.keys(preferences).some((key) => !ALERT_PREFERENCE_RULES[key])) throw new Error('Invalid alert preference categories');
    const next = {};
    for (const [key, rule] of Object.entries(ALERT_PREFERENCE_RULES)) {
      const value = preferences[key];
      if (typeof value.enabled !== 'boolean' || typeof value.inApp !== 'boolean' || typeof value.email !== 'boolean') throw new Error(`Invalid delivery preferences for ${rule.label}`);
      next[key] = { enabled: value.enabled, inApp: value.inApp, email: value.email };
      for (const threshold of [rule.threshold, rule.secondaryThreshold].filter(Boolean)) {
        const number = Number(value[threshold.field]);
        if (!Number.isFinite(number) || number < threshold.min || number > threshold.max) throw new Error(`${threshold.label} must be between ${threshold.min} and ${threshold.max}`);
        next[key][threshold.field] = number;
      }
    }
    const ctx = await adminContext();
    await putSetting(`alert_preferences.${ctx.userId}`, next, 'Admin alert preferences');
    invalidate('notifications');
    return { preferences: next, rules: ALERT_PREFERENCE_RULES };
  },
  async markNotificationRead(id) {
    const set = readSet();
    set.add(id);
    saveReadSet(set);
    if (String(id).startsWith('db-')) {
      await supabase.from('notifications').update({ read_at: nowIso() }).eq('id', String(id).slice(3));
    }
    invalidate('notifications');
    return { ok: true };
  },
  async markAllNotificationsRead() {
    const list = await buildNotifications();
    const set = readSet();
    list.forEach((item) => set.add(item.id));
    saveReadSet(set);
    const dbIds = list.filter((item) => item.dbId && !item.read).map((item) => item.dbId);
    if (dbIds.length) await supabase.from('notifications').update({ read_at: nowIso() }).in('id', dbIds);
    invalidate('notifications');
    return { ok: true };
  },

  /* ----- global search ----- */
  async search(q) {
    const s = clean(q);
    if (!s) return [];
    const pages = [
      ['Page', 'Financial Management & Settlement Monitoring', 'finance'], ['Page', 'Refund & Dispute Management', 'refunds'],
      ['Page', 'Audit Logs', 'audit'], ['Page', 'Notification & Alert Management', 'alerts'], ['Page', 'My Admin Profile', 'profile'],
      ['Page', 'System Monitor', 'monitor'], ['Page', 'Settings', 'settings'], ['Page', 'Smart Routing', 'routing'],
      ['Page', 'Reconciliation', 'reconciliation'], ['Page', 'Risk & Fraud Monitoring', 'risk'], ['Page', 'Admin Users', 'admin-users'],
    ].filter(([, label]) => label.toLowerCase().includes(s.toLowerCase())).map(([type, label, page]) => ({ type, label, page }));
    const [merchants, txs, providers] = await Promise.all([
      rows(supabase.from('merchants').select('business_name,merchant_code').or(`business_name.ilike.${like(s)},merchant_code.ilike.${like(s)}`).is('deleted_at', null).limit(4)),
      rows(supabase.from('transactions').select('public_id,amount_minor,status').or(`public_id.ilike.${like(s)},merchant_order_ref.ilike.${like(s)}`).order('created_at', { ascending: false }).limit(4)),
      rows(supabase.from('payment_providers').select('name').ilike('name', like(s)).limit(3)),
    ]);
    return [
      ...merchants.map((merchant) => ({ type: 'Merchant', label: `${merchant.business_name} · ${merchant.merchant_code}`, page: 'merchants' })),
      ...txs.map((tx) => ({ type: 'Transaction', label: `${tx.public_id} · ৳ ${major(tx.amount_minor).toLocaleString('en-IN')} · ${uiTxStatus(tx.status)}`, page: 'transactions', id: tx.public_id })),
      ...providers.map((provider) => ({ type: 'Provider', label: provider.name, page: 'providers' })),
      ...pages,
    ].slice(0, 8);
  },

  /* ----- realtime ----- */
  /** Subscribes to row changes on the realtime-enabled tables. Returns an unsubscribe function. */
  subscribe(onChange) {
    const channel = supabase.channel('admin-dashboard-live');
    ['transactions', 'refunds', 'merchants', 'payment_attempts', 'webhook_deliveries'].forEach((table) => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => {
        invalidate(table === 'merchants' ? 'merchants' : table === 'refunds' ? 'refunds' : 'tx:', 'providers', 'notifications', 'merchants:context');
        onChange(table);
      });
    });
    channel.subscribe();
    return () => { supabase.removeChannel(channel); };
  },
};

export default DataService;
