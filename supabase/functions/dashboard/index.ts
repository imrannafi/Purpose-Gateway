// Purpose Gateway — dashboard actions that need server-side secrets.
// Requires a signed-in Supabase Auth user (merchant member or platform admin).
//
//   POST /merchants/:id/keys                 { environment }  → new key pair, secret shown ONCE
//   POST /merchants/:id/keys/:keyId/revoke
//   GET  /merchants/:id/webhook-secret?environment=test
//   POST /merchants/:id/webhook-secret       { environment }  → rotate, secret shown ONCE
//   POST /merchants/:id/webhook-secret/reveal { environment }
//   POST /merchants/:id/webhook-endpoints    { environment, url, description?, events? }
//   POST /merchants/:id/webhook-endpoints/:endpointId { status }  enable/disable
//   POST /merchants/:id/webhooks/test        { environment, url? }
//   POST /merchants/:id/payments             { environment, …create payment body }
//   POST /merchants/:id/payments/:paymentId/cancel { environment }
//   POST /merchants/:id/payments/:paymentId/refunds { environment, amount_minor?, reason? }
//
// Reads (transactions, keys list, logs …) go straight to Supabase from the
// dashboards and are protected by RLS.
import { assertEnvironmentAllowed, authenticateUser, requireMember, rollKeyPair, type DashboardUser } from "../_shared/auth.ts";
import { db, must } from "../_shared/db.ts";
import { errorResponse, HttpError, json, preflight, readJson, routePath } from "../_shared/http.ts";
import { cancelPayment, createPayment, getMerchantPayment, paymentJson } from "../_shared/payments.ts";
import type { Environment } from "../_shared/providers.ts";
import { parseCreatePayment, webhookUrl } from "../_shared/validate.ts";
import { getOrCreateSigningSecret, rotateSigningSecret, signPayload } from "../_shared/webhooks.ts";
import { refundPayment } from "../_shared/refunds.ts";

const EVENTS = ["payment.created", "payment.succeeded", "payment.attempt_failed", "payment.cancelled", "payment.expired", "refund.succeeded", "refund.failed"];

function environmentOf(v: unknown): Environment {
  if (v === "test" || v === "live") return v;
  throw new HttpError(422, "validation_error", 'environment must be "test" or "live".', { field: "environment" });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight("public")!;
  try {
    const user = await authenticateUser(req);
    const path = routePath(req, "dashboard");
    const m = path.match(/^\/merchants\/([0-9a-f-]{36})(\/.*)?$/i);
    if (!m) throw new HttpError(404, "not_found", "Not found.");
    return await route(req, user, m[1], m[2] ?? "/");
  } catch (err) {
    return errorResponse(err, "public");
  }
});

async function route(req: Request, user: DashboardUser, merchantId: string, sub: string): Promise<Response> {
  const isPost = req.method === "POST";
  const body = isPost ? await readJson(req) : {};

  // ---- API keys ------------------------------------------------------
  if (sub === "/keys" && isPost) {
    const merchant = await requireMember(user, merchantId, ["owner", "admin", "developer"]);
    const environment = environmentOf(body.environment);
    assertEnvironmentAllowed(merchant, environment);
    const keys = await rollKeyPair(merchantId, environment, user.id);
    await audit(user, merchantId, "api_keys.rolled", { environment });
    return json({ ...keys, environment, notice: "Copy the secret key now. It will not be shown again." }, 201, "public");
  }
  const revoke = sub.match(/^\/keys\/([0-9a-f-]{36})\/revoke$/i);
  if (revoke && isPost) {
    await requireMember(user, merchantId, ["owner", "admin", "developer"]);
    const rows = must(await db().from("api_keys").update({ status: "revoked", revoked_at: new Date().toISOString(), revoked_by: user.id })
      .eq("id", revoke[1]).eq("merchant_id", merchantId).eq("status", "active").select("id"), "revoke key");
    if (!rows?.length) throw new HttpError(404, "key_not_found", "No active key with that id.");
    await audit(user, merchantId, "api_key.revoked", { key_id: revoke[1] });
    return json({ revoked: true }, 200, "public");
  }

  // ---- Webhook signing secret ---------------------------------------
  if (sub === "/webhook-secret" && req.method === "GET") {
    await requireMember(user, merchantId, ["owner", "admin", "developer"]);
    const environment = environmentOf(new URL(req.url).searchParams.get("environment"));
    const row = must(await db().from("webhook_signing_secrets").select("last_four, created_at, rotated_at")
      .eq("merchant_id", merchantId).eq("environment", environment).maybeSingle(), "load secret");
    return json({ exists: !!row, ...(row ?? {}) }, 200, "public");
  }
  if (sub === "/webhook-secret" && isPost) {
    const merchant = await requireMember(user, merchantId, ["owner", "admin", "developer"]);
    const environment = environmentOf(body.environment);
    assertEnvironmentAllowed(merchant, environment);
    const secret = await rotateSigningSecret(merchantId, environment, user.id);
    await audit(user, merchantId, "webhook_secret.rotated", { environment });
    return json({ secret, environment, notice: "Copy this signing secret now. It will not be shown again." }, 201, "public");
  }
  if (sub === "/webhook-secret/reveal" && isPost) {
    await requireMember(user, merchantId, ["owner", "admin", "developer"]);
    const environment = environmentOf(body.environment);
    const { secret } = await getOrCreateSigningSecret(merchantId, environment);
    await audit(user, merchantId, "webhook_secret.revealed", { environment });
    return json({ secret, environment }, 200, "public");
  }

  // ---- Webhook endpoints --------------------------------------------
  if (sub === "/webhook-endpoints" && isPost) {
    const merchant = await requireMember(user, merchantId, ["owner", "admin", "developer"]);
    const environment = environmentOf(body.environment);
    assertEnvironmentAllowed(merchant, environment);
    const url = webhookUrl(body.url, "url");
    if (!url) throw new HttpError(422, "validation_error", "url is required.", { field: "url" });
    const events = Array.isArray(body.events) && body.events.length
      ? body.events.filter((e): e is string => typeof e === "string" && EVENTS.includes(e))
      : EVENTS;
    await getOrCreateSigningSecret(merchantId, environment);
    const secretRow = must(await db().from("webhook_signing_secrets").select("secret_ciphertext, last_four")
      .eq("merchant_id", merchantId).eq("environment", environment).single(), "load secret") as { secret_ciphertext: string; last_four: string };
    const row = must(await db().from("webhook_endpoints").insert({
      merchant_id: merchantId, environment, url,
      description: typeof body.description === "string" ? body.description.slice(0, 200) : null,
      enabled_events: events, status: "enabled", created_by: user.id,
      signing_secret_encrypted: "\\x" + [...new TextEncoder().encode(secretRow.secret_ciphertext)].map((b) => b.toString(16).padStart(2, "0")).join(""),
      signing_secret_last_four: secretRow.last_four, signing_secret_ref: `webhook_signing_secrets:${environment}`,
    }).select("id, url, environment, enabled_events, status, created_at").single(), "create endpoint");
    await audit(user, merchantId, "webhook_endpoint.created", { url, environment });
    return json(row, 201, "public");
  }
  const ep = sub.match(/^\/webhook-endpoints\/([0-9a-f-]{36})$/i);
  if (ep && isPost) {
    await requireMember(user, merchantId, ["owner", "admin", "developer"]);
    const status = body.status === "enabled" || body.status === "disabled" ? body.status : null;
    if (!status) throw new HttpError(422, "validation_error", 'status must be "enabled" or "disabled".', { field: "status" });
    const rows = must(await db().from("webhook_endpoints").update({ status, consecutive_failures: 0 })
      .eq("id", ep[1]).eq("merchant_id", merchantId).select("id, status"), "update endpoint");
    if (!rows?.length) throw new HttpError(404, "endpoint_not_found", "Endpoint not found.");
    return json(rows[0], 200, "public");
  }
  if (sub === "/webhooks/test" && isPost) {
    await requireMember(user, merchantId, ["owner", "admin", "developer"]);
    const environment = environmentOf(body.environment);
    const url = webhookUrl(body.url, "url");
    const targets = url ? [url] : (must(await db().from("webhook_endpoints").select("url").eq("merchant_id", merchantId)
      .eq("environment", environment).eq("status", "enabled"), "load endpoints") as { url: string }[]).map((e) => e.url);
    if (!targets.length) throw new HttpError(422, "validation_error", "Add a webhook endpoint first, or pass a url.", { field: "url" });
    const { secret } = await getOrCreateSigningSecret(merchantId, environment);
    const event = { id: `evt_test_${crypto.randomUUID().replace(/-/g, "")}`, type: "webhook.test", created_at: new Date().toISOString(),
                    environment, data: { message: "This is a test webhook from Purpose Gateway." } };
    const raw = JSON.stringify(event);
    const results = [];
    for (const target of targets.slice(0, 5)) {
      const started = Date.now();
      try {
        const res = await fetch(target, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(8000), body: raw,
          headers: { "Content-Type": "application/json", "User-Agent": "PurposeGateway-Webhooks/1.0", "PG-Event-Id": event.id,
                     "PG-Event-Type": event.type, "PG-Delivery-Attempt": "1", "PG-Signature": await signPayload(secret, raw) } });
        results.push({ url: target, delivered: res.ok, response_status: res.status, duration_ms: Date.now() - started });
      } catch (e) {
        results.push({ url: target, delivered: false, response_status: null, error: e instanceof Error ? e.message : "network error", duration_ms: Date.now() - started });
      }
    }
    return json({ event_id: event.id, results }, 200, "public");
  }

  // ---- Payments created from the dashboard --------------------------
  if (sub === "/payments" && isPost) {
    const merchant = await requireMember(user, merchantId, ["owner", "admin", "finance", "developer"]);
    const environment = environmentOf(body.environment);
    assertEnvironmentAllowed(merchant, environment);
    const input = parseCreatePayment(body, environment);
    const result = await createPayment({ merchantId, environment, apiKeyId: null,
      idempotencyKey: req.headers.get("idempotency-key"), input, source: "dashboard" });
    await audit(user, merchantId, "payment.created_from_dashboard", { payment_id: result.body.payment_id, environment });
    return json(result.body, result.status, "public");
  }
  const cancel = sub.match(/^\/payments\/(PGT-\d{1,18})\/cancel$/);
  if (cancel && isPost) {
    await requireMember(user, merchantId, ["owner", "admin", "finance", "developer"]);
    const environment = environmentOf(body.environment);
    const tx = await getMerchantPayment(merchantId, environment, cancel[1]);
    const updated = await cancelPayment(tx, "merchant", "dashboard");
    await audit(user, merchantId, "payment.cancelled_from_dashboard", { payment_id: cancel[1] });
    return json({ payment: await paymentJson(updated) }, 200, "public");
  }

  const refundMatch = sub.match(/^\/payments\/(PGT-\d{1,18})\/refunds$/);
  if (refundMatch && isPost) {
    await requireMember(user, merchantId, ["owner", "admin", "finance"]);
    const environment = environmentOf(body.environment);
    const tx = await getMerchantPayment(merchantId, environment, refundMatch[1]);
    const amount = body.amount_minor === undefined || body.amount_minor === null ? null : Number(body.amount_minor);
    const result = await refundPayment(tx, { amountMinor: amount, reason: body.reason, note: body.note, source: "dashboard" });
    await audit(user, merchantId, "refund.created_from_dashboard", { payment_id: refundMatch[1], amount_minor: result.refund.amount_minor });
    return json(result, 201, "public");
  }

  throw new HttpError(404, "not_found", "Not found.");
}

async function audit(user: DashboardUser, merchantId: string, action: string, metadata: Record<string, unknown>) {
  const r = await db().from("audit_logs").insert({
    actor_type: user.isAdmin ? "admin" : "merchant_user", actor_profile_id: user.id, merchant_id: merchantId,
    action, metadata,
  });
  if (r.error) console.error("audit", r.error.message);
}
