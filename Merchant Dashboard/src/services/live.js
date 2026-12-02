/**
 * Live data layer: the same functions as the mock API, backed by Purpose Gateway.
 *
 *  - Reads go straight to Supabase with the signed-in member's session; row-level
 *    security limits every query to that member's merchant.
 *  - Actions that need server-side secrets or provider calls (refunds) go
 *    through the `dashboard` Edge Function.
 *  - Dashboard KPIs, revenue, balance and notifications are computed from the
 *    merchant's real transactions.
 *  - Sections with no backend yet (payouts, payment links, team invites,
 *    support, two-factor) return empty data and explain that on actions.
 */
import { supabase, SUPABASE_URL } from "./supabase.js";
import { dhakaDate, filterTransactions, withDuplicateFlags } from "../lib/transactions.js";

const notYet = (what) => { throw new Error(`${what} isn't connected in this demo yet.`); };

/* ---------------------------------------------------------------- session */
let ctxPromise = null;
export function resetLiveContext() { ctxPromise = null; txCache = null; }

/** Signed-in member: { authUser, membership: { role, merchant }, profile }. */
export function memberContext() {
  if (!ctxPromise) {
    ctxPromise = (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw Object.assign(new Error("Please sign in."), { code: "unauthenticated" });
      const [{ data: membership, error: mErr }, { data: profile }] = await Promise.all([
        supabase.from("merchant_members").select("role, display_title, merchant_id, merchants(*)")
          .eq("profile_id", user.id).eq("status", "active").order("created_at").limit(1).maybeSingle(),
        supabase.from("profiles").select("id, full_name, email, avatar_url").eq("id", user.id).maybeSingle(),
      ]);
      if (mErr) throw mErr;
      if (!membership?.merchants) throw Object.assign(new Error("This account isn't linked to a merchant yet."), { code: "no_merchant" });
      return { authUser: user, membership, merchant: membership.merchants, profile };
    })();
    ctxPromise.catch(() => { ctxPromise = null; });
  }
  return ctxPromise;
}

/* ---------------------------------------------------------------- transactions */
const STATUS = {
  succeeded: "success", authorized: "success", initiated: "pending", pending: "pending", requires_action: "pending",
  processing: "processing", failed: "failed", cancelled: "cancelled", refunded: "refunded", partially_refunded: "partially_refunded",
  chargeback: "failed",
};
const PAID = ["success", "partially_refunded", "refunded"];

const TX_SELECT = "id, public_id, status, amount_minor, fee_minor, net_minor, refunded_minor, currency, environment, provider_reference, " +
  "payer_account_masked, card_brand, card_last4, failure_code, failure_message, created_at, paid_at, merchant_order_ref, description, customer_id, " +
  "customers(full_name, email, phone), payment_providers(code, name), payment_methods(code)";

function toTxDTO(r) {
  const method = r.payment_methods?.code ?? null;
  const masked = r.payer_account_masked;
  const cardLast4 = r.card_last4 || (method === "card" && masked ? masked.replace(/\D/g, "").slice(-4) : null);
  const refunded = Number(r.refunded_minor) || 0;
  const fee = Number(r.fee_minor) || 0;
  const status = r.status === "cancelled" && r.failure_code === "expired" ? "cancelled" : STATUS[r.status] ?? r.status;
  return {
    id: r.id,
    public_id: r.public_id,
    status,
    amount_minor: Number(r.amount_minor),
    fee_minor: fee,
    net_minor: PAID.includes(status) ? Number(r.amount_minor) - fee - refunded : 0,
    refunded_minor: refunded,
    currency: r.currency,
    environment: r.environment,
    provider_code: r.payment_providers?.code ?? null,
    provider_name: r.payment_providers?.name ?? (method === "group" ? "Group payment" : "—"),
    method_code: method,
    customer_id: r.customer_id,
    customer_name: r.customers?.full_name || "Guest",
    customer_email: r.customers?.email ?? null,
    customer_phone: r.customers?.phone ?? null,
    payer_account_masked: method === "card" ? null : masked,
    card_brand: method === "card" ? (r.card_brand || r.payment_providers?.code) : null,
    card_last4: cardLast4,
    provider_reference: r.provider_reference,
    failure_code: r.failure_code,
    failure_message: r.failure_message,
    order_id: r.merchant_order_ref,
    description: r.description,
    created_at: r.created_at,
    paid_at: r.paid_at,
  };
}

let txCache = null; // { at, rows }
async function allTransactions({ fresh = false } = {}) {
  if (!fresh && txCache && Date.now() - txCache.at < 4000) return txCache.rows;
  const { merchant } = await memberContext();
  const { data, error } = await supabase.from("transactions").select(TX_SELECT)
    .eq("merchant_id", merchant.id).order("created_at", { ascending: false }).limit(1000);
  if (error) throw error;
  const rows = data.map(toTxDTO);
  txCache = { at: Date.now(), rows };
  return rows;
}

/* ---------------------------------------------------------------- analytics helpers */
const DAY = 86400000;
const startOfDhakaDay = (d = new Date()) => new Date(`${dhakaDate(d.toISOString())}T00:00:00+06:00`);
const pct = (cur, prev) => (prev ? +(((cur - prev) / prev) * 100).toFixed(1) : cur ? 100 : 0);
const RANGE_DAYS = { today: 1, last_7_days: 7, last_30_days: 30, last_90_days: 90 };

function stats(rows) {
  const paid = rows.filter((t) => PAID.includes(t.status));
  const failed = rows.filter((t) => ["failed", "cancelled"].includes(t.status));
  const settled = paid.length + failed.length;
  return {
    revenue: paid.reduce((a, t) => a + t.amount_minor, 0),
    count: rows.length,
    failed: failed.length,
    rate: settled ? +((paid.length / settled) * 100).toFixed(1) : 0,
  };
}

function sparkline(rows, from, to, fn) {
  const n = 16, step = (to - from) / n;
  return Array.from({ length: n }, (_, i) => {
    const a = from + i * step, b = a + step;
    return fn(rows.filter((t) => { const x = new Date(t.created_at).getTime(); return x >= a && x < b; }));
  });
}

/* ---------------------------------------------------------------- API */
const PROVIDER_COLORS = {
  bkash: "#E2136E", nagad: "#F26522", rocket: "#8C3494", upay: "#FFC20E", tap: "#0A7B3E", surecash: "#1B75BB", ok_wallet: "#ED1C24",
  mcash: "#0B6E4F", mycash: "#E4002B", firstcash: "#00703C", cellfin: "#00A651", visa: "#1A1F71", mastercard: "#EB001B",
  amex: "#2E77BC", purpose_wallet: "#5B3CF0", group: "#6D3CF0", card: "#2B5CF6", bank: "#0F766E",
};

async function providerCatalog() {
  const { data, error } = await supabase.from("payment_providers")
    .select("id, code, name, integration_status, fee_percent, fee_fixed_minor, sort_order, brand_color, payment_methods(code)")
    .order("sort_order");
  if (error) throw error;
  return data;
}

const prefKey = (m) => `pg.paymentPreferences.${m.id}`;
const settingsKey = (m) => `pg.merchantSettings.${m.id}`;
const readKey = (m) => `pg.notificationsReadAt.${m.id}`;
const DEFAULT_SETTINGS = {
  payout_schedule: "manual",
  notify_email: { payment_failed: true, payout: true, weekly_report: true, payment_success: false, refund: true, security: true },
  notify_sms: { payout: true, payment: false },
};
const readLocal = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const writeLocal = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ } };

async function dashboardFn(path, body) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/dashboard${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token ?? ""}` },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || "The request failed. Please try again.");
  return data;
}

const ROLE_TITLE = { owner: "Owner", admin: "Admin", finance: "Finance", developer: "Developer", support: "Support", viewer: "Viewer" };

const live = {
  async getSession() {
    const { authUser, membership, merchant, profile } = await memberContext();
    return {
      merchant,
      user: {
        id: authUser.id,
        merchant_id: merchant.id,
        full_name: profile?.full_name || authUser.email.split("@")[0],
        display_title: membership.display_title || ROLE_TITLE[membership.role] || "Merchant",
        email: profile?.email || authUser.email,
        role: membership.role,
        avatar_url: profile?.avatar_url ?? null,
      },
      subscription: { plan_code: "test", plan_name: "Test mode", status: "active", upgrade_plan_code: null },
    };
  },

  async getDashboardSummary(range = "last_30_days") {
    const rows = await allTransactions();
    const now = Date.now();
    const from = range === "today" ? startOfDhakaDay().getTime() : now - RANGE_DAYS[range] * DAY;
    const span = now - from;
    const inRange = (a, b) => rows.filter((t) => { const x = new Date(t.created_at).getTime(); return x >= a && x < b; });
    const cur = inRange(from, now + 1), prev = inRange(from - span, from);
    const c = stats(cur), p = stats(prev);
    return {
      range,
      total_revenue_minor: c.revenue, revenue_change_pct: pct(c.revenue, p.revenue),
      success_rate_pct: c.rate, success_rate_change_pct: +(c.rate - p.rate).toFixed(1),
      total_transactions: c.count, transactions_change_pct: pct(c.count, p.count),
      failed_payments: c.failed, failed_change_pct: pct(c.failed, p.failed),
      sparklines: {
        revenue: sparkline(cur, from, now, (r) => stats(r).revenue),
        success_rate: sparkline(cur, from, now, (r) => stats(r).rate),
        transactions: sparkline(cur, from, now, (r) => r.length),
        failed: sparkline(cur, from, now, (r) => stats(r).failed),
      },
    };
  },

  async getRevenueSeries(period = "this_month") {
    const paid = (await allTransactions()).filter((t) => PAID.includes(t.status));
    const today = dhakaDate(new Date().toISOString());
    const [y, m] = today.split("-").map(Number);
    const ym = (yy, mm) => `${yy}-${String(mm).padStart(2, "0")}`;
    const sumWhere = (pred) => paid.filter((t) => pred(dhakaDate(t.created_at))).reduce((a, t) => a + t.amount_minor, 0);
    let points, prev, granularity = "day";
    if (period === "this_year") {
      granularity = "month";
      points = Array.from({ length: m }, (_, i) => ({ date: ym(y, i + 1), value_minor: sumWhere((d) => d.startsWith(ym(y, i + 1))) }));
      prev = sumWhere((d) => d.startsWith(String(y - 1)));
    } else {
      const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
      const target = period === "last_month" ? ym(py, pm) : ym(y, m);
      const [ty, tm] = target.split("-").map(Number);
      const days = period === "last_month" ? new Date(ty, tm, 0).getDate() : Number(today.slice(8));
      points = Array.from({ length: days }, (_, i) => {
        const date = `${target}-${String(i + 1).padStart(2, "0")}`;
        return { date, value_minor: sumWhere((d) => d === date) };
      });
      const [qy, qm] = tm === 1 ? [ty - 1, 12] : [ty, tm - 1];
      prev = sumWhere((d) => d.startsWith(ym(qy, qm)));
    }
    const total = points.reduce((a, p) => a + p.value_minor, 0);
    return { period, granularity, total_minor: total, previous_total_minor: prev, change_pct: pct(total, prev), points };
  },

  async getBalance() {
    const { merchant } = await memberContext();
    const rows = await allTransactions();
    const available = rows.filter((t) => PAID.includes(t.status)).reduce((a, t) => a + t.net_minor, 0);
    const pending = rows.filter((t) => t.status === "pending").reduce((a, t) => a + t.amount_minor, 0);
    return { merchant_id: merchant.id, currency: "BDT", available_minor: available, pending_minor: pending, reserved_minor: 0, updated_at: new Date().toISOString() };
  },

  async getPaymentProviders() {
    const { merchant } = await memberContext();
    return (await providerCatalog()).map((p) => {
      const available = p.integration_status === "available";
      return {
        id: p.id, code: p.code, name: p.name, method_code: p.payment_methods?.code ?? "other",
        brand_color: p.brand_color || PROVIDER_COLORS[p.code] || "#64748B", logo_url: null,
        availability: available ? "available" : "unavailable", availability_label: available ? "Operational (demo)" : "Integration pending",
        fee_percent: Number(p.fee_percent) || 0, fixed_fee_minor: Number(p.fee_fixed_minor) || 0, sort_order: p.sort_order,
        status: available ? "active" : null, environment: available ? "test" : null, connected_at: available ? merchant.created_at : null,
      };
    });
  },

  async getConnectedGateways() {
    return (await live.getPaymentProviders()).filter((p) => p.status === "active");
  },

  async getPaymentPreferences() {
    const { merchant } = await memberContext();
    return readLocal(prefKey(merchant), { mobile_banking: "bkash", card: "visa", bank_transfer: "" });
  },
  async updatePaymentPreferences(preferences) {
    const { merchant } = await memberContext();
    const next = { mobile_banking: preferences.mobile_banking || "", card: preferences.card || "", bank_transfer: preferences.bank_transfer || "" };
    writeLocal(prefKey(merchant), next);
    return next;
  },
  async updateGatewayStatus() { throw new Error("In this demo every available provider is enabled for all merchants."); },
  async connectGateway() { throw new Error("In this demo every available provider is enabled for all merchants."); },

  async listTransactions(params = {}) {
    return filterTransactions(await allTransactions({ fresh: true }), params);
  },
  async getTransaction(publicId) {
    const rows = withDuplicateFlags(await allTransactions({ fresh: true }));
    const tx = rows.find((t) => t.public_id === publicId);
    if (!tx) throw new Error("Transaction not found");
    return tx;
  },

  async listRefunds() {
    const { merchant } = await memberContext();
    const { data, error } = await supabase.from("refunds")
      .select("id, public_id, amount_minor, reason, status, created_at, updated_at, transactions(public_id, customers(full_name))")
      .eq("merchant_id", merchant.id).order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return data.map((r) => ({
      id: r.id, public_id: r.public_id, transaction_public_id: r.transactions?.public_id ?? "—",
      customer_name: r.transactions?.customers?.full_name || "Guest", amount_minor: Number(r.amount_minor),
      reason: r.reason, status: r.status, requested_at: r.created_at, updated_at: r.updated_at,
    }));
  },
  async createRefund(publicId, { amount_minor, reason }) {
    const { merchant } = await memberContext();
    const tx = (await allTransactions({ fresh: true })).find((t) => t.public_id === publicId);
    if (!tx) throw new Error("Transaction not found");
    const { refund } = await dashboardFn(`/merchants/${merchant.id}/payments/${encodeURIComponent(publicId)}/refunds`,
      { environment: tx.environment, amount_minor, reason });
    txCache = null;
    return {
      id: refund.refund_id, public_id: refund.refund_id, transaction_public_id: publicId, customer_name: tx.customer_name,
      amount_minor: refund.amount_minor, reason: refund.reason, status: refund.status, requested_at: refund.created_at, updated_at: refund.created_at,
    };
  },

  async listPayoutAccounts() { return { accounts: [], rules: { min_payout_minor: 50000, payout_fee_minor: 0 } }; },
  async listPayouts() { return []; },
  async setDefaultPayoutAccount() { return notYet("Payout accounts"); },
  async createPayout() { return notYet("Payouts"); },

  async listPaymentLinks() { return []; },
  async createPaymentLink() { return notYet("Payment links"); },
  async updatePaymentLinkStatus() { return notYet("Payment links"); },

  async updateProfile(profile) {
    const { authUser, merchant } = await memberContext();
    const patch = {
      business_name: profile.business_name.trim(), legal_name: profile.legal_name.trim() || null, business_type: profile.business_type,
      industry: profile.industry.trim() || null, email: profile.business_email.trim(), phone: profile.phone.trim() || null,
      website_url: profile.website_url.trim() || null, address_line1: profile.address_line1.trim() || null,
      city: profile.city.trim() || null, postal_code: profile.postal_code.trim() || null,
    };
    const { error: e1 } = await supabase.from("merchants").update(patch).eq("id", merchant.id);
    if (e1) throw new Error(e1.message.includes("permission") ? "Only owners and admins can edit the business profile." : e1.message);
    const { error: e2 } = await supabase.from("profiles").update({ full_name: profile.full_name.trim() }).eq("id", authUser.id);
    if (e2) throw e2;
    resetLiveContext();
    const session = await live.getSession();
    return { merchant: session.merchant, user: session.user };
  },

  async getMerchantSettings() {
    const { merchant } = await memberContext();
    return readLocal(settingsKey(merchant), DEFAULT_SETTINGS);
  },
  async updateMerchantSettings(settings) {
    const { merchant } = await memberContext();
    if (!["manual", "daily", "weekly", "monthly"].includes(settings.payout_schedule)) throw new Error("Invalid payout schedule.");
    const next = { payout_schedule: settings.payout_schedule, notify_email: { ...settings.notify_email }, notify_sms: { ...settings.notify_sms } };
    writeLocal(settingsKey(merchant), next);
    return next;
  },

  async listTeamMembers() {
    const { merchant } = await memberContext();
    const { data, error } = await supabase.from("merchant_members")
      .select("id, role, status, invited_at, created_at, profiles!merchant_members_profile_id_fkey(full_name, email)").eq("merchant_id", merchant.id).order("created_at");
    if (error) throw error;
    return data.map((m) => ({
      id: m.id, full_name: m.profiles?.full_name ?? "", email: m.profiles?.email ?? "", role: m.role,
      status: m.status, invited_at: m.invited_at ?? m.created_at,
    }));
  },
  async inviteTeamMember() { return notYet("Team invitations"); },
  async removeTeamMember() { return notYet("Team management"); },

  async changePassword({ current_password, new_password }) {
    const { authUser } = await memberContext();
    if (typeof new_password !== "string" || new_password.length < 12) throw new Error("New password must be at least 12 characters.");
    const { error: e1 } = await supabase.auth.signInWithPassword({ email: authUser.email, password: current_password });
    if (e1) throw new Error("Current password could not be verified.");
    const { error: e2 } = await supabase.auth.updateUser({ password: new_password });
    if (e2) throw new Error(e2.message);
    return { changed: true };
  },
  async getTwoFactorStatus() { return { two_factor_enabled: false }; },
  async startTwoFactorSetup() { return notYet("Two-factor sign-in"); },
  async confirmTwoFactor() { return notYet("Two-factor sign-in"); },
  async disableTwoFactor() { return notYet("Two-factor sign-in"); },

  async createSupportTicket() { return notYet("Support requests"); },
  async listSupportTickets() { return []; },
  async getSupportTicket() { return notYet("Support requests"); },

  /** Recent payment activity as notifications (read state kept in this browser). */
  async listNotifications() {
    const { merchant } = await memberContext();
    const readAt = readLocal(readKey(merchant), null);
    const rows = (await allTransactions()).slice(0, 15);
    const money = (minor) => `৳${(minor / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    return rows.filter((t) => t.status !== "pending").map((t) => {
      const at = t.paid_at || t.created_at;
      const base = { id: `ntf_${t.id}`, created_at: at, read_at: readAt && readAt >= at ? readAt : null };
      if (PAID.includes(t.status)) {
        return { ...base, type: t.status === "success" ? "payout" : "system",
          title: t.status === "success" ? "Payment received" : "Payment refunded",
          body: `#${t.public_id} · ${money(t.amount_minor)} from ${t.customer_name} via ${t.provider_name}.` };
      }
      return { ...base, type: "payment_failed", title: t.status === "failed" ? "Payment failed" : "Payment cancelled",
        body: `#${t.public_id} · ${money(t.amount_minor)} from ${t.customer_name} was not completed.` };
    });
  },
  async markAllNotificationsRead() {
    const { merchant } = await memberContext();
    writeLocal(readKey(merchant), new Date().toISOString());
    return null;
  },
};

export default live;
