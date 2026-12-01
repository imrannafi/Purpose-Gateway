// Purpose Gateway — Merchant REST API (server-to-server).
//
// Base URL: https://<project>.supabase.co/functions/v1/api
// Auth:     Authorization: Bearer sk_test_… | sk_live_…
//
//   POST /v1/payments/create            create a payment, returns checkout_url
//   POST /v1/payments                   (alias of /create)
//   GET  /v1/payments                   list recent payments
//   GET  /v1/payments/:payment_id       retrieve a payment
//   POST /v1/payments/:payment_id/verify  re-check the outcome with the provider
//   POST /v1/payments/:payment_id/cancel  cancel an unpaid payment
//   POST /v1/payments/:payment_id/refunds refund a succeeded payment
//   POST /v1/webhooks/test              send a signed test webhook
//
// Internal (cron): POST /internal/webhooks/dispatch with header x-cron-secret.
import { authenticateApiKey, type ApiContext } from "../_shared/auth.ts";
import { timingSafeEqual } from "../_shared/crypto.ts";
import { db, must } from "../_shared/db.ts";
import { clientIp, errorResponse, HttpError, json, preflight, readJson, routePath } from "../_shared/http.ts";
import { cancelPayment, createPayment, getMerchantPayment, paymentJson, verifyWithProvider, loadTx, type TxRow } from "../_shared/payments.ts";
import { adapterFor } from "../_shared/providers.ts";
import { parseCreatePayment, webhookUrl } from "../_shared/validate.ts";
import { background, dispatchDue, getOrCreateSigningSecret, signPayload } from "../_shared/webhooks.ts";

const PAYMENT_PATH = /^\/v1\/payments\/(PGT-\d{1,18})(\/(verify|cancel|refunds))?$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight("none")!;
  const started = Date.now();
  const requestId = `req_${crypto.randomUUID().replace(/-/g, "")}`;
  const path = routePath(req, "api");
  let ctx: ApiContext | null = null;
  let response: Response;
  let errorCode: string | null = null;

  try {
    if (path === "/internal/webhooks/dispatch" && req.method === "POST") return await internalDispatch(req);
    ctx = await authenticateApiKey(req);
    response = await route(req, path, ctx, requestId);
  } catch (err) {
    errorCode = err instanceof HttpError ? err.code : "internal_error";
    response = errorResponse(err, "none", requestId);
  }

  // Log every authenticated request (unauthenticated ones have no merchant to attribute).
  if (ctx) {
    const method = ["GET", "POST", "PUT", "PATCH", "DELETE"].includes(req.method) ? req.method : "POST";
    background(Promise.resolve(db().rpc("gw_log_api_request", {
      p_request_id: requestId, p_merchant: ctx.merchant.id, p_api_key: ctx.apiKeyId, p_env: ctx.environment,
      p_method: method, p_path: path, p_status: response.status, p_latency: Date.now() - started,
      p_ip: clientIp(req), p_user_agent: req.headers.get("user-agent"), p_error_code: errorCode,
    })).then((r) => { if (r.error) console.error("log request", r.error.message); }));
  }
  response.headers.set("PG-Request-Id", requestId);
  return response;
});

async function route(req: Request, path: string, ctx: ApiContext, requestId: string): Promise<Response> {
  const { merchant, environment } = ctx;

  if ((path === "/v1/payments/create" || path === "/v1/payments") && req.method === "POST") {
    const input = parseCreatePayment(await readJson(req), environment);
    const result = await createPayment({
      merchantId: merchant.id, environment, apiKeyId: ctx.apiKeyId,
      idempotencyKey: req.headers.get("idempotency-key"), input, source: "api",
    });
    return json({ ...result.body, request_id: requestId }, result.status);
  }

  if (path === "/v1/payments" && req.method === "GET") {
    const url = new URL(req.url);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 20) || 20));
    let q = db().from("transactions").select("id").eq("merchant_id", merchant.id).eq("environment", environment)
      .order("created_at", { ascending: false }).limit(limit);
    const status = url.searchParams.get("status");
    if (status) q = q.eq("status", status);
    const orderId = url.searchParams.get("order_id");
    if (orderId) q = q.eq("merchant_order_ref", orderId);
    const ids = must(await q, "list payments") as { id: string }[];
    const data = await Promise.all(ids.map(async ({ id }) => paymentJson((await loadTx({ id }))!)));
    return json({ success: true, data, request_id: requestId });
  }

  const m = path.match(PAYMENT_PATH);
  if (m) {
    const [, publicId, , action] = m;
    const tx = await getMerchantPayment(merchant.id, environment, publicId);

    if (!action && req.method === "GET") {
      return json({ success: true, payment: await paymentJson(tx), request_id: requestId });
    }
    if (action === "verify" && req.method === "POST") {
      const r = await verifyWithProvider(tx);
      return json({ success: true, verified: r.verified, detail: r.detail, payment: await paymentJson(r.tx), request_id: requestId });
    }
    if (action === "cancel" && req.method === "POST") {
      const updated = await cancelPayment(tx, "merchant", "api");
      return json({ success: true, payment: await paymentJson(updated), request_id: requestId });
    }
    if (action === "refunds" && req.method === "POST") {
      return await refund(req, tx, requestId);
    }
  }

  if (path === "/v1/webhooks/test" && req.method === "POST") {
    return await testWebhook(req, ctx, requestId);
  }

  throw new HttpError(404, "not_found", `No route for ${req.method} ${path}.`);
}

/** Refunds go through the provider that took the payment; nothing is simulated. */
async function refund(req: Request, tx: TxRow, requestId: string): Promise<Response> {
  const body = await readJson(req);
  if (!["succeeded", "partially_refunded"].includes(tx.status)) {
    throw new HttpError(409, "payment_not_refundable", `Only succeeded payments can be refunded (status is "${tx.status}").`);
  }
  const provider = tx.provider_id
    ? must(await db().from("payment_providers").select("code, supports_refund").eq("id", tx.provider_id).maybeSingle(), "load provider")
    : null;
  const adapter = provider ? adapterFor(provider.code) : null;
  if (!provider || !provider.supports_refund || !adapter?.refund || !adapter.isConfigured(tx.environment)) {
    throw new HttpError(409, "refund_unavailable", "Refunds are not available for this payment's provider yet.");
  }
  // When a provider adapter with refund support is registered, the refund is
  // created as `pending`, sent to the provider, and settled from its response.
  void body;
  throw new HttpError(501, "refund_not_implemented", "Provider refunds will be enabled together with the provider integration.");
}

async function testWebhook(req: Request, ctx: ApiContext, requestId: string): Promise<Response> {
  const body = await readJson(req);
  const target = webhookUrl(body.url, "url");
  const targets: string[] = [];
  if (target) targets.push(target);
  else {
    const eps = must(await db().from("webhook_endpoints").select("url").eq("merchant_id", ctx.merchant.id)
      .eq("environment", ctx.environment).eq("status", "enabled"), "load endpoints") as { url: string }[];
    targets.push(...eps.map((e) => e.url));
  }
  if (!targets.length) throw new HttpError(422, "validation_error", "Pass a url, or add a webhook endpoint in the dashboard first.", { field: "url" });

  const { secret } = await getOrCreateSigningSecret(ctx.merchant.id, ctx.environment);
  const event = {
    id: `evt_test_${crypto.randomUUID().replace(/-/g, "")}`, type: "webhook.test", created_at: new Date().toISOString(),
    environment: ctx.environment, data: { message: "This is a test webhook from Purpose Gateway.", merchant: ctx.merchant.business_name },
  };
  const raw = JSON.stringify(event);
  const results = [];
  for (const url of targets.slice(0, 5)) {
    const started = Date.now();
    try {
      const res = await fetch(url, {
        method: "POST", redirect: "manual", signal: AbortSignal.timeout(8000),
        headers: { "Content-Type": "application/json", "User-Agent": "PurposeGateway-Webhooks/1.0", "PG-Event-Id": event.id,
                   "PG-Event-Type": event.type, "PG-Delivery-Attempt": "1", "PG-Signature": await signPayload(secret, raw) },
        body: raw,
      });
      results.push({ url, delivered: res.status >= 200 && res.status < 300, response_status: res.status, duration_ms: Date.now() - started });
    } catch (e) {
      results.push({ url, delivered: false, response_status: null, error: e instanceof Error ? e.message : "network error", duration_ms: Date.now() - started });
    }
  }
  return json({ success: true, event_id: event.id, results, request_id: requestId });
}

/** Called every minute by pg_cron to retry queued webhook deliveries. */
async function internalDispatch(req: Request): Promise<Response> {
  const expected = Deno.env.get("CRON_SECRET") ?? "";
  const got = req.headers.get("x-cron-secret") ?? "";
  if (!expected || !timingSafeEqual(expected, got)) return json({ error: "forbidden" }, 403);
  const processed = await dispatchDue({ limit: 50 });
  return json({ processed });
}
