// Input validation for payment creation. Never trust client-submitted values.
import { HttpError } from "./http.ts";
import type { Environment } from "./providers.ts";

export interface CreatePaymentInput {
  amountMinor: number;
  currency: "BDT";
  orderRef: string;
  description: string | null;
  successUrl: string;
  cancelUrl: string;
  webhookUrl: string | null;
  customer: { name?: string; email?: string; phone?: string } | null;
  metadata: Record<string, string | number | boolean | null>;
  items: Array<{ name: string; quantity: number; unit_amount: number }>;
  expiresMinutes: number;
}

const MAX_AMOUNT_MINOR = 100_000_000; // ৳1,000,000 per payment
const MIN_AMOUNT_MINOR = 1_000;       // ৳10

function fail(field: string, message: string): never {
  throw new HttpError(422, "validation_error", message, { field });
}

function str(v: unknown, field: string, { max, required = false, min = 0 }: { max: number; required?: boolean; min?: number }): string | null {
  if (v === undefined || v === null || v === "") {
    if (required) fail(field, `${field} is required.`);
    return null;
  }
  if (typeof v !== "string") fail(field, `${field} must be a string.`);
  const s = v.trim();
  if (s.length < min || s.length > max) fail(field, `${field} must be ${min}–${max} characters.`);
  if (/[\u0000-\u001f]/.test(s)) fail(field, `${field} contains control characters.`);
  return s;
}

function isPrivateHost(host: string): boolean {
  return /^(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.0\.0\.0|\[?::1\]?$)/i.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host.endsWith(".local") || host.endsWith(".internal");
}

/** Redirect URLs: https, or http://localhost in test mode (for local development). */
export function redirectUrl(v: unknown, field: string, environment: Environment, required: boolean): string | null {
  const s = str(v, field, { max: 2048, required });
  if (s === null) return null;
  let u: URL;
  try { u = new URL(s); } catch { fail(field, `${field} must be a valid absolute URL.`); }
  const localTest = environment === "test" && u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
  if (u.protocol !== "https:" && !localTest) fail(field, `${field} must use https.`);
  if (u.username || u.password) fail(field, `${field} must not contain credentials.`);
  return u.toString();
}

/** Webhook URLs are called by our servers: https and publicly routable only (SSRF guard). */
export function webhookUrl(v: unknown, field = "webhook_url"): string | null {
  const s = str(v, field, { max: 2048 });
  if (s === null) return null;
  let u: URL;
  try { u = new URL(s); } catch { fail(field, `${field} must be a valid absolute URL.`); }
  if (u.protocol !== "https:") fail(field, `${field} must use https.`);
  if (u.username || u.password) fail(field, `${field} must not contain credentials.`);
  if (isPrivateHost(u.hostname)) fail(field, `${field} must be a public address.`);
  if (u.port && !["443", "8443"].includes(u.port)) fail(field, `${field} must use port 443 or 8443.`);
  return u.toString();
}

export function parseAmountToMinor(v: unknown): number {
  if (typeof v === "string" && /^\d+(\.\d{1,2})?$/.test(v.trim())) v = Number(v);
  if (typeof v !== "number" || !Number.isFinite(v)) fail("amount", "amount must be a number in BDT, e.g. 1500 or 1500.50.");
  const minor = Math.round(v * 100);
  if (Math.abs(v * 100 - minor) > 1e-6) fail("amount", "amount can have at most 2 decimal places.");
  if (minor < MIN_AMOUNT_MINOR) fail("amount", "amount must be at least 10 BDT.");
  if (minor > MAX_AMOUNT_MINOR) fail("amount", "amount must not exceed 1,000,000 BDT.");
  return minor;
}

export function parseCreatePayment(body: Record<string, unknown>, environment: Environment): CreatePaymentInput {
  const amountMinor = parseAmountToMinor(body.amount);
  const currency = (body.currency ?? "BDT");
  if (currency !== "BDT") fail("currency", "Only BDT is supported.");
  const orderRef = str(body.order_id, "order_id", { max: 64, required: true, min: 1 })!;
  if (!/^[A-Za-z0-9._:\-\/#]+$/.test(orderRef)) fail("order_id", "order_id may contain letters, digits and . _ : - / # only.");
  const description = str(body.description, "description", { max: 255 });

  const successUrl = redirectUrl(body.success_url, "success_url", environment, true)!;
  const cancelUrl = redirectUrl(body.cancel_url, "cancel_url", environment, true)!;
  const hook = webhookUrl(body.webhook_url);

  let customer: CreatePaymentInput["customer"] = null;
  if (body.customer !== undefined && body.customer !== null) {
    if (typeof body.customer !== "object" || Array.isArray(body.customer)) fail("customer", "customer must be an object.");
    const c = body.customer as Record<string, unknown>;
    const name = str(c.name, "customer.name", { max: 120 }) ?? undefined;
    const email = str(c.email, "customer.email", { max: 254 }) ?? undefined;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) fail("customer.email", "customer.email is not a valid email address.");
    let phone = str(c.phone, "customer.phone", { max: 20 }) ?? undefined;
    if (phone) {
      phone = phone.replace(/[\s-]/g, "");
      if (!/^\+?\d{8,15}$/.test(phone)) fail("customer.phone", "customer.phone is not a valid phone number.");
    }
    customer = name || email || phone ? { name, email, phone } : null;
  }

  const metadata: CreatePaymentInput["metadata"] = {};
  if (body.metadata !== undefined && body.metadata !== null) {
    if (typeof body.metadata !== "object" || Array.isArray(body.metadata)) fail("metadata", "metadata must be an object.");
    const entries = Object.entries(body.metadata as Record<string, unknown>);
    if (entries.length > 20) fail("metadata", "metadata can have at most 20 keys.");
    for (const [k, val] of entries) {
      if (!/^[A-Za-z0-9_.-]{1,40}$/.test(k)) fail("metadata", `metadata key "${k}" is invalid.`);
      if (val !== null && !["string", "number", "boolean"].includes(typeof val)) fail("metadata", `metadata.${k} must be a string, number, boolean or null.`);
      if (typeof val === "string" && val.length > 500) fail("metadata", `metadata.${k} is too long (max 500).`);
      metadata[k] = val as string | number | boolean | null;
    }
  }

  const items: CreatePaymentInput["items"] = [];
  if (body.items !== undefined && body.items !== null) {
    if (!Array.isArray(body.items) || body.items.length > 50) fail("items", "items must be an array of at most 50 entries.");
    body.items.forEach((raw, i) => {
      if (!raw || typeof raw !== "object") fail(`items[${i}]`, "Each item must be an object.");
      const it = raw as Record<string, unknown>;
      const name = str(it.name, `items[${i}].name`, { max: 120, required: true, min: 1 })!;
      const quantity = Number(it.quantity ?? 1);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 10_000) fail(`items[${i}].quantity`, "quantity must be a whole number ≥ 1.");
      const unit = it.unit_amount === undefined ? undefined : Number(it.unit_amount);
      if (unit !== undefined && (!Number.isFinite(unit) || unit < 0)) fail(`items[${i}].unit_amount`, "unit_amount must be ≥ 0.");
      items.push({ name, quantity, unit_amount: unit ?? 0 });
    });
    // Items are informational (shown on the checkout). The charged amount is `amount`.
  }

  let expiresMinutes = 30;
  if (body.expires_in_minutes !== undefined) {
    const n = Number(body.expires_in_minutes);
    if (!Number.isInteger(n) || n < 5 || n > 1440) fail("expires_in_minutes", "expires_in_minutes must be 5–1440.");
    expiresMinutes = n;
  }

  return { amountMinor, currency: "BDT", orderRef, description, successUrl, cancelUrl, webhookUrl: hook, customer, metadata, items, expiresMinutes };
}

/** Canonical fingerprint of a create request for idempotency checks. */
export function canonicalCreate(input: CreatePaymentInput): string {
  const metadata = Object.keys(input.metadata).sort().map((k) => [k, input.metadata[k]]);
  const customer = input.customer ? [input.customer.name ?? null, input.customer.email ?? null, input.customer.phone ?? null] : null;
  return JSON.stringify([input.amountMinor, input.currency, input.orderRef, input.description, input.successUrl,
    input.cancelUrl, input.webhookUrl, customer, metadata, input.items, input.expiresMinutes]);
}
