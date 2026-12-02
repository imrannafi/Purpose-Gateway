// Server-side client for the Purpose Gateway merchant API.
// The secret key comes from an environment variable and never reaches the browser.
const DEFAULT_BASE = "https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api";

export class GatewayError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

export async function gateway(path, { method = "GET", body, idempotencyKey } = {}) {
  const key = process.env.PG_SECRET_KEY;
  if (!key) throw new GatewayError("The store is not configured: PG_SECRET_KEY is missing.", 500, "not_configured");
  const base = (process.env.PG_API_BASE || DEFAULT_BASE).replace(/\/+$/, "");
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;

  let res;
  try {
    res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000) });
  } catch {
    throw new GatewayError("Couldn't reach the payment gateway. Please try again.", 502, "gateway_unreachable");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new GatewayError(data?.error?.message || "The payment gateway returned an error.", res.status, data?.error?.code);
  return data;
}
