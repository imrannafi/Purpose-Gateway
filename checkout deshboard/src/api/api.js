/**
 * Hosted checkout client. Talks only to the public "checkout" Edge Function,
 * identified by the unguessable session token in the URL (/checkout/cs_…).
 * No keys are needed or stored in the browser; the server decides what the
 * customer may see and never trusts amounts or statuses sent from here.
 */
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || "").replace(/\/+$/, "");
const BASE = `${SUPABASE_URL}/functions/v1/checkout`;

export const isConfigured = Boolean(SUPABASE_URL);

export class CheckoutError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function call(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CheckoutError("We couldn't reach Purpose Gateway. Check your connection and try again.", "network_error", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new CheckoutError(data?.error?.message || "Something went wrong. Please try again.", data?.error?.code || "error", res.status);
  }
  return data;
}

/** Session token from the page URL, or null when the page was opened directly. */
export function tokenFromUrl() {
  const m = window.location.pathname.match(/\/checkout\/(cs_(?:test|live)_[0-9A-Za-z]{32})\/?$/);
  return m ? m[1] : null;
}

/** True when the customer just came back from a provider's hosted page. */
export function isProviderReturn() {
  return new URLSearchParams(window.location.search).get("return") === "1";
}

const checkoutApi = {
  /** GET /sessions/:token → { payment, merchant, methods, redirect_url } */
  getSession: (token) => call(`/sessions/${token}`),
  /** POST /sessions/:token/attempts → { redirect_url } (provider-hosted page) */
  startAttempt: (token, providerCode, payerAccount) =>
    call(`/sessions/${token}/attempts`, { method: "POST", body: { provider_code: providerCode, payer_account: payerAccount } }),
  /** POST /sessions/:token/cancel → session (with merchant cancel redirect_url) */
  cancel: (token) => call(`/sessions/${token}/cancel`, { method: "POST" }),
  /** GET /sessions/:token/return → session after server-side provider verification */
  verifyReturn: (token) => call(`/sessions/${token}/return`),
  /** POST /sessions/:token/group → session with the new group (share links for everyone) */
  createGroup: (token, organizerName, friends) =>
    call(`/sessions/${token}/group`, { method: "POST", body: { organizer_name: organizerName, friends } }),
  /** POST /sessions/:token/group/cancel → session (group removed, other methods available again) */
  cancelGroup: (token) => call(`/sessions/${token}/group/cancel`, { method: "POST" }),
};

/* Group share links: /group/<gp_token> (a friend's own share). */
export function shareTokenFromUrl() {
  const m = window.location.pathname.match(/^\/group\/(gp_[0-9A-Za-z]{32})\/?$/);
  return m ? m[1] : null;
}
export const shareApi = {
  get: (t) => call(`/group/${t}`),
  pay: (t, providerCode, payerAccount) => call(`/group/${t}/attempts`, { method: "POST", body: { provider_code: providerCode, payer_account: payerAccount } }),
  verifyReturn: (t) => call(`/group/${t}/return`),
};

export default checkoutApi;

/* ------------------------------------------------------------------ */
/* Demo provider simulator (university showcase): /demo-pay/<dpay_id>  */
/* Stands in for a mobile-banking provider's hosted page.             */
/* ------------------------------------------------------------------ */
const DEMO_BASE = `${SUPABASE_URL}/functions/v1/demo-provider`;

async function demoCall(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(DEMO_BASE + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CheckoutError("We couldn't reach the demo provider. Check your connection and try again.", "network_error", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new CheckoutError(data?.error?.message || "Something went wrong. Please try again.", data?.error?.code || "error", res.status);
    err.details = data?.error?.details;
    throw err;
  }
  return data;
}

/** Demo payment id from /demo-pay/<id>, or null. */
export function demoIdFromUrl() {
  const m = window.location.pathname.match(/^\/demo-pay\/(dpay_[0-9A-Za-z]{32})\/?$/);
  return m ? m[1] : null;
}

export const demoProviderApi = {
  get: (id) => demoCall(`/payments/${id}`),
  authorize: (id, otp, simulate) => demoCall(`/payments/${id}/authorize`, { method: "POST", body: { otp, simulate } }),
  cancel: (id) => demoCall(`/payments/${id}/cancel`, { method: "POST" }),
};
