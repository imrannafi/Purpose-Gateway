// Small helpers for the Web-standard (Request → Response) functions.
import { timingSafeEqual } from "node:crypto";
import { GatewayError } from "./gateway.js";

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export function fail(err) {
  if (err instanceof GatewayError) return json({ error: err.message, code: err.code }, err.status >= 500 ? 502 : err.status);
  console.error(err);
  return json({ error: "Something went wrong." }, 500);
}

/** Admin endpoints: header x-admin-password must match STORE_ADMIN_PASSWORD. */
export function isAdmin(request) {
  const expected = process.env.STORE_ADMIN_PASSWORD || "";
  const got = request.headers.get("x-admin-password") || "";
  if (!expected || got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

/** The store's public origin (for success/cancel/webhook URLs). */
export function siteOrigin(request) {
  return (process.env.PUBLIC_BASE_URL || new URL(request.url).origin).replace(/\/+$/, "");
}

/** Only the fields the storefront needs; customer details stay on the server. */
export function publicOrder(p) {
  return {
    payment_id: p.payment_id, order_id: p.order_id, status: p.status, amount: p.amount, currency: p.currency,
    provider: p.provider, provider_reference: p.provider_reference, paid_at: p.paid_at, created_at: p.created_at,
    refunded_amount: p.refunded_amount, environment: p.environment,
  };
}
