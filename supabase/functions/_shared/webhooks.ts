// Signed webhook delivery with retries.
//
// Signature header (verify it on your server):
//   PG-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<raw body>")>
// The secret is the merchant's webhook signing secret (whsec_…) for the
// environment, shown once in the dashboard when created/rotated.
import { db, must } from "./db.ts";
import { decryptSecret, encryptSecret, hmacSha256Hex, randomBase62 } from "./crypto.ts";
import type { Environment } from "./providers.ts";

const MAX_ATTEMPTS = 8;
const BACKOFF_SECONDS = [60, 300, 900, 3600, 3 * 3600, 6 * 3600, 12 * 3600]; // after attempts 1..7
const TIMEOUT_MS = 8000;

export async function getOrCreateSigningSecret(merchantId: string, environment: Environment): Promise<{ secret: string; created: boolean }> {
  const row = must(await db().from("webhook_signing_secrets").select("secret_ciphertext")
    .eq("merchant_id", merchantId).eq("environment", environment).maybeSingle(), "load signing secret");
  if (row) return { secret: await decryptSecret(row.secret_ciphertext), created: false };
  return { secret: await rotateSigningSecret(merchantId, environment, null), created: true };
}

export async function rotateSigningSecret(merchantId: string, environment: Environment, profileId: string | null): Promise<string> {
  const secret = `whsec_${randomBase62(40)}`;
  const ciphertext = await encryptSecret(secret);
  must(await db().from("webhook_signing_secrets").upsert({
    merchant_id: merchantId, environment, secret_ciphertext: ciphertext, last_four: secret.slice(-4),
    created_by: profileId, rotated_at: new Date().toISOString(),
  }, { onConflict: "merchant_id,environment" }), "store signing secret");
  // Keep dashboard-configured endpoints' copies in sync (column is NOT NULL, server-only).
  must(await db().from("webhook_endpoints").update({
    signing_secret_encrypted: "\\x" + [...new TextEncoder().encode(ciphertext)].map((b) => b.toString(16).padStart(2, "0")).join(""),
    signing_secret_last_four: secret.slice(-4),
  }).eq("merchant_id", merchantId).eq("environment", environment), "sync endpoint secrets");
  return secret;
}

export async function signPayload(secret: string, body: string, timestamp = Math.floor(Date.now() / 1000)): Promise<string> {
  return `t=${timestamp},v1=${await hmacSha256Hex(secret, `${timestamp}.${body}`)}`;
}

interface DeliveryRow {
  id: string; attempt: number; event_id: string; event_type: string; merchant_id: string | null;
  environment: Environment | null; target_url: string | null; webhook_endpoint_id: string | null;
  webhook_endpoints: { url: string; status: string; merchant_id: string; environment: Environment } | null;
  events: { public_id: string; type: string; payload: unknown; created_at: string; environment: Environment; merchant_id: string } | null;
}

/** Deliver one queued webhook. Returns the HTTP status (or null on network error). */
export async function deliver(row: DeliveryRow): Promise<{ status: number | null; ok: boolean; durationMs: number; error?: string }> {
  const ev = row.events!;
  const url = row.target_url ?? row.webhook_endpoints?.url;
  const merchantId = row.merchant_id ?? ev.merchant_id;
  const environment = row.environment ?? ev.environment;
  const attempt = row.attempt; // attempt number of this try (1-based, CHECK 1..20)
  const started = Date.now();
  let status: number | null = null, ok = false, error: string | undefined, responseBody = "";

  if (!url || (row.webhook_endpoints && row.webhook_endpoints.status !== "enabled")) {
    error = "endpoint disabled";
  } else {
    const { secret } = await getOrCreateSigningSecret(merchantId, environment);
    const body = JSON.stringify({ id: ev.public_id, type: ev.type, created_at: ev.created_at, environment, data: ev.payload });
    const signature = await signPayload(secret, body);
    try {
      const res = await fetch(url, {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "PurposeGateway-Webhooks/1.0",
          "PG-Event-Id": ev.public_id,
          "PG-Event-Type": ev.type,
          "PG-Delivery-Attempt": String(attempt),
          "PG-Signature": signature,
        },
        body,
      });
      status = res.status;
      ok = res.status >= 200 && res.status < 300;
      responseBody = (await res.text().catch(() => "")).slice(0, 2000);
    } catch (e) {
      error = e instanceof Error ? e.message.slice(0, 300) : "network error";
    }
  }

  const durationMs = Date.now() - started;
  const finalFailure = !ok && attempt >= MAX_ATTEMPTS;
  must(await db().from("webhook_deliveries").update({
    // A scheduled retry is the next attempt number; final states keep this one.
    attempt: ok || finalFailure ? attempt : attempt + 1,
    status: ok ? "succeeded" : finalFailure ? "failed" : "retrying",
    response_status: status,
    response_body: responseBody || null,
    duration_ms: durationMs,
    error_message: ok ? null : (error ?? `HTTP ${status}`),
    delivered_at: ok ? new Date().toISOString() : null,
    next_retry_at: ok || finalFailure ? null : new Date(Date.now() + BACKOFF_SECONDS[Math.min(attempt - 1, BACKOFF_SECONDS.length - 1)] * 1000).toISOString(),
    request_headers: { "PG-Event-Id": ev.public_id, "PG-Event-Type": ev.type, "PG-Delivery-Attempt": String(attempt) },
  }).eq("id", row.id), "record delivery");

  if (row.webhook_endpoint_id) {
    const ep = await db().from("webhook_endpoints").select("consecutive_failures").eq("id", row.webhook_endpoint_id).maybeSingle();
    const failures = ok ? 0 : (ep.data?.consecutive_failures ?? 0) + 1;
    await db().from("webhook_endpoints").update({ consecutive_failures: failures }).eq("id", row.webhook_endpoint_id);
  }
  return { status, ok, durationMs, error };
}

const SELECT_DELIVERY = "id, attempt, event_id, event_type, merchant_id, environment, target_url, webhook_endpoint_id, " +
  "webhook_endpoints(url, status, merchant_id, environment), events(public_id, type, payload, created_at, environment, merchant_id)";

/** Deliver due webhooks (optionally only those of one event or payment). */
export async function dispatchDue({ eventId, transactionId, limit = 25 }: { eventId?: string; transactionId?: string; limit?: number } = {}): Promise<number> {
  let q = db().from("webhook_deliveries").select(SELECT_DELIVERY)
    .in("status", ["pending", "retrying"]).lte("next_retry_at", new Date().toISOString())
    .order("next_retry_at", { ascending: true }).limit(limit);
  if (eventId) q = q.eq("event_id", eventId);
  if (transactionId) q = q.eq("transaction_id", transactionId);
  const rows = must(await q, "load due deliveries") as unknown as DeliveryRow[];
  for (const row of rows) {
    // Claim the row so concurrent dispatchers don't double-send.
    const claimed = must(await db().from("webhook_deliveries").update({ next_retry_at: new Date(Date.now() + 60_000).toISOString() })
      .eq("id", row.id).eq("attempt", row.attempt).in("status", ["pending", "retrying"]).select("id"), "claim delivery");
    if (!claimed?.length) continue;
    await deliver(row);
  }
  return rows.length;
}

/** Deliver everything queued for a payment (e.g. right after a status change). */
export async function dispatchForTransaction(transactionId: string): Promise<void> {
  try { await dispatchDue({ transactionId }); } catch (e) { console.error("dispatchForTransaction", e); }
}

/** Run work after the response is sent (Supabase Edge Runtime), awaiting it elsewhere. */
export function background(p: Promise<unknown>): void {
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(p); else p.catch((e) => console.error("background", e));
}
