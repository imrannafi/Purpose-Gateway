/**
 * Reference content for the deployed Purpose Gateway REST API
 * (supabase/functions/api). Used to correct older documentation rows that
 * still describe the pre-launch draft API, and as the source for
 * supabase/migrations/20261207000100_developer_docs.sql.
 */
import { SUPABASE_URL } from "../services/supabase";

export const API_BASE = SUPABASE_URL + "/functions/v1/api";

/** Real endpoints, keyed by the operation ids seeded in public.api_endpoints. */
export const ENDPOINTS = {
  "payments.create": { method: "POST", path: "/v1/payments/create", summary: "Create a payment", description: "Creates a payment and returns a hosted `checkout_url`. Redirect your customer there to pay; the outcome is sent to your webhook endpoints." },
  "payments.get": { method: "GET", path: "/v1/payments/{payment_id}", summary: "Retrieve a payment", description: "Returns the current state of a payment, including its status, amount and refunds." },
  "payments.list": { method: "GET", path: "/v1/payments", summary: "List payments", description: "Returns your most recent payments for the key's environment, newest first." },
  "refunds.create": { method: "POST", path: "/v1/payments/{payment_id}/refunds", summary: "Refund a payment", description: "Refunds a succeeded payment in full or in part. Omit `amount` to refund the remaining balance." },
  "payments.cancel": { method: "POST", path: "/v1/payments/{payment_id}/cancel", summary: "Cancel a payment", description: "Cancels a payment that has not been paid yet." },
  "payments.verify": { method: "POST", path: "/v1/payments/{payment_id}/verify", summary: "Verify a payment", description: "Re-checks the latest attempt directly with the payment provider and returns the updated payment." },
  "webhooks.create": { method: "POST", path: "/v1/webhooks/test", summary: "Send a test webhook", description: "Webhook endpoints are registered from the **Webhooks** page of this portal. This endpoint sends a signed `webhook.test` event to your enabled endpoints (or to `url` if given)." },
};

const CREATE_BODY = `{
    "amount": 1000,
    "currency": "BDT",
    "order_id": "order_1001",
    "description": "Order #1001",
    "success_url": "https://example.com/checkout/success",
    "cancel_url": "https://example.com/checkout/cancel",
    "customer": { "name": "Rahim Ahmed", "phone": "+8801700000000" }
  }`;

/** Samples for POST /v1/payments/create. `{{KEY}}` is replaced with the signed-in developer's secret key. */
export const CODE_SAMPLES = {
  curl: `curl -X POST ${API_BASE}/v1/payments/create \\
  -H "Authorization: Bearer {{KEY}}" \\
  -H "Content-Type: application/json" \\
  -H "Idempotency-Key: order_1001" \\
  -d '${CREATE_BODY.replace(/\n {2}/g, "\n")}'`,
  node: `const res = await fetch("${API_BASE}/v1/payments/create", {
  method: "POST",
  headers: {
    "Authorization": "Bearer {{KEY}}",
    "Content-Type": "application/json",
    "Idempotency-Key": "order_1001",
  },
  body: JSON.stringify({
    amount: 1000,
    currency: "BDT",
    order_id: "order_1001",
    success_url: "https://example.com/checkout/success",
    cancel_url: "https://example.com/checkout/cancel",
  }),
});
const payment = await res.json();
console.log(payment.payment_id, payment.checkout_url);`,
  python: `import requests

res = requests.post(
    "${API_BASE}/v1/payments/create",
    headers={
        "Authorization": "Bearer {{KEY}}",
        "Idempotency-Key": "order_1001",
    },
    json={
        "amount": 1000,
        "currency": "BDT",
        "order_id": "order_1001",
        "success_url": "https://example.com/checkout/success",
        "cancel_url": "https://example.com/checkout/cancel",
    },
)
payment = res.json()
print(payment["payment_id"], payment["checkout_url"])`,
  php: `<?php
$ch = curl_init("${API_BASE}/v1/payments/create");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer {{KEY}}",
        "Content-Type: application/json",
        "Idempotency-Key: order_1001",
    ],
    CURLOPT_POSTFIELDS => json_encode([
        "amount" => 1000,
        "currency" => "BDT",
        "order_id" => "order_1001",
        "success_url" => "https://example.com/checkout/success",
        "cancel_url" => "https://example.com/checkout/cancel",
    ]),
]);
$payment = json_decode(curl_exec($ch), true);
echo $payment["payment_id"] . " " . $payment["checkout_url"];`,
};

/** True when a stored sample/doc still targets the draft API host. */
export const isOutdated = (text) => /api\.purposegateway\.com|\/pay\b|pk_test_…/.test(String(text || ""));

const ERROR_ROWS = [
  ["400", "`invalid_json`", "The body is not valid JSON."],
  ["401", "`missing_api_key` · `invalid_api_key` · `api_key_revoked` · `publishable_key_not_allowed`", "Send an active secret key as `Authorization: Bearer sk_…`."],
  ["403", "`live_mode_disabled` · `merchant_inactive` · `ip_not_allowed`", "The key or account cannot be used for this request."],
  ["404", "`payment_not_found` · `not_found`", "No such payment for this key's environment."],
  ["409", "`payment_not_cancellable` · `payment_not_refundable` · `idempotency_conflict` · `idempotency_in_progress`", "The request conflicts with the payment's current state."],
  ["413", "`payload_too_large`", "The body exceeds 64 KB."],
  ["422", "`validation_error`", "A field is missing or invalid; `error.details.field` names it."],
  ["5xx", "`internal_error` · `database_error` · `refund_failed`", "Retry with exponential backoff and the same Idempotency-Key."],
];

const table = (head, rows) => ["| " + head.join(" | ") + " |", "| " + head.map(() => "---").join(" | ") + " |", ...rows.map((r) => "| " + r.join(" | ") + " |")].join("\n");

/** Markdown bodies for the seeded guide articles (by slug). */
export const DOC_BODIES = {
  auth: `Every request to the REST API is authenticated with your **secret key**, sent as a Bearer token.

\`\`\`
Authorization: Bearer {{KEY}}
\`\`\`

## Key types

${table(["Key", "Prefix", "Use"], [
    ["Secret", "`sk_test_` / `sk_live_`", "Server-side API calls. Never put it in a browser, app or repository."],
    ["Publishable", "`pk_test_` / `pk_live_`", "Identifies your account in client code. The REST API rejects it."],
  ])}

- Test keys work only in the sandbox and never move real money.
- Live keys can be used once Purpose Gateway approves live mode for your business.
- A secret key is shown **once**, when it is generated. If you lose it, roll the keys on the **API Keys** page; the old keys stop working immediately.

Base URL: \`${API_BASE}\``,

  idempotency: `Send an \`Idempotency-Key\` header with \`POST /v1/payments/create\` so a retried request never creates a second payment.

\`\`\`
Idempotency-Key: order_1001
\`\`\`

- Keys are 8–128 characters: letters, digits and \`. _ : -\`.
- Replaying the same key with the same body returns the original payment with \`"idempotent_replay": true\`.
- Reusing a key with a different body returns \`409 idempotency_conflict\`.
- While the first request is still running, a replay returns \`409 idempotency_in_progress\`; retry after a short delay.`,

  errors: `Errors use conventional HTTP status codes and a JSON body:

\`\`\`
{
  "success": false,
  "error": { "code": "validation_error", "message": "amount must be at least 10 BDT.", "details": { "field": "amount" } },
  "request_id": "req_…"
}
\`\`\`

${table(["Status", "Codes", "Meaning"], ERROR_ROWS)}

Quote the \`request_id\` when you contact support.`,

  "rate-limits": `Requests are logged per API key and appear in **API Usage Overview** on this portal.

- There is no fixed per-key request quota today. Keep traffic reasonable and avoid tight polling loops; rely on webhooks for payment outcomes.
- Retry \`5xx\` responses and network errors with exponential backoff (for example 1 s, 2 s, 4 s), reusing the same \`Idempotency-Key\`.
- Do not retry \`4xx\` responses without fixing the request.`,

  "webhook-signatures": `Every webhook is a \`POST\` with a JSON body and these headers:

${table(["Header", "Value"], [
    ["`PG-Event-Id`", "Unique event id (`evt_…`). Use it to ignore duplicates."],
    ["`PG-Event-Type`", "For example `payment.succeeded`."],
    ["`PG-Delivery-Attempt`", "1 for the first attempt; retries increase it."],
    ["`PG-Signature`", "`t=<unix seconds>,v1=<hex HMAC-SHA256>`"],
  ])}

To verify, compute HMAC-SHA256 of \`<t>.<raw body>\` with your environment's signing secret (reveal it on the **Webhooks** page) and compare it with \`v1\` in constant time. Reject events whose \`t\` is more than 5 minutes old.

\`\`\`
import crypto from "node:crypto";

export function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const expected = crypto.createHmac("sha256", secret).update(t + "." + rawBody).digest("hex");
  const fresh = Math.abs(Date.now() / 1000 - Number(t)) < 300;
  return fresh && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}
\`\`\`

Respond with any \`2xx\` status within 8 seconds. Failed deliveries are retried with backoff.

Events: \`payment.created\`, \`payment.succeeded\`, \`payment.attempt_failed\`, \`payment.cancelled\`, \`payment.expired\`, \`refund.succeeded\`, \`refund.failed\`.`,

  bkash: `bKash is offered on the hosted checkout page. You do not choose the method in the API: create a payment, redirect the customer to \`checkout_url\`, and they pick bKash there.

- Amounts are in BDT (minimum 10, maximum 1,000,000).
- In the sandbox the provider is simulated, so you can test success and failure without a real wallet.
- The final result arrives as a \`payment.succeeded\` or \`payment.attempt_failed\` webhook.`,

  nagad: `Nagad is offered on the hosted checkout page. Create a payment, redirect the customer to \`checkout_url\`, and they choose Nagad there.

- In the sandbox the provider is simulated.
- Listen for \`payment.succeeded\` / \`payment.attempt_failed\` webhooks rather than relying on the redirect.`,

  rocket: `Rocket is offered on the hosted checkout page. Create a payment, redirect the customer to \`checkout_url\`, and they choose Rocket there.

- In the sandbox the provider is simulated.
- Confirm the outcome with webhooks or \`GET /v1/payments/{payment_id}\`.`,

  cards: `Visa, Mastercard and American Express are offered on the hosted checkout page, so card data never touches your servers.

- In the sandbox, use the test cards shown on the checkout page.
- Card payments can be refunded with \`POST /v1/payments/{payment_id}/refunds\`.`,
};

const PAYMENT_RESPONSE = `{
  "success": true,
  "payment_id": "PGT-100245",
  "status": "initiated",
  "checkout_url": "https://…/checkout?token=…",
  "idempotent_replay": false,
  "payment": { "payment_id": "PGT-100245", "amount": 1000, "currency": "BDT", "status": "initiated", … }
}`;

/** Markdown for the API reference pages (by operation id). */
export function endpointMarkdown(operationId) {
  const ep = ENDPOINTS[operationId];
  if (!ep) return "";
  const parts = [ep.description];
  if (operationId === "payments.create") {
    parts.push("## Body\n\n" + table(["Field", "Type", "Notes"], [
      ["`amount`", "number", "Required. BDT, up to 2 decimals (10 – 1,000,000)."],
      ["`currency`", "string", "Optional. Only `BDT`."],
      ["`order_id`", "string", "Required. Your reference, max 64 characters."],
      ["`success_url`", "string", "Required. https (http://localhost allowed with test keys)."],
      ["`cancel_url`", "string", "Required. Same rules as `success_url`."],
      ["`description`", "string", "Optional, max 255 characters."],
      ["`customer`", "object", "Optional `name`, `email`, `phone`."],
      ["`webhook_url`", "string", "Optional per-payment webhook target (https)."],
      ["`metadata`", "object", "Optional, up to 20 string/number/boolean values."],
    ]));
    parts.push("## Example\n\n```\n" + CODE_SAMPLES.curl + "\n```");
    parts.push("## Response `201`\n\n```\n" + PAYMENT_RESPONSE + "\n```");
  } else if (operationId === "refunds.create") {
    parts.push("## Body\n\n" + table(["Field", "Type", "Notes"], [
      ["`amount`", "number", "Optional. Defaults to the refundable balance."],
      ["`reason`", "string", "Optional: `requested_by_customer`, `duplicate`, `fraudulent`, `other`."],
    ]));
    parts.push("## Example\n\n```\ncurl -X POST " + API_BASE + "/v1/payments/PGT-100245/refunds \\\n  -H \"Authorization: Bearer {{KEY}}\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{ \"amount\": 500, \"reason\": \"requested_by_customer\" }'\n```");
  } else {
    const path = ep.path.replace("{payment_id}", "PGT-100245");
    parts.push("## Example\n\n```\ncurl -X " + ep.method + " " + API_BASE + path + " \\\n  -H \"Authorization: Bearer {{KEY}}\"\n```");
  }
  return parts.join("\n\n");
}

/** Walkthrough used by the quick-start tutorial modal. */
export const TUTORIAL_CHAPTERS = [
  { title: "Grab your test secret key", text: "Open API Keys and roll your test keys. Copy the secret key (sk_test_…) right away — it is shown once.", code: "export PG_KEY=sk_test_…" },
  { title: "Create a payment", text: "POST /v1/payments/create with an amount in BDT, your order id and redirect URLs.", code: "curl -X POST " + API_BASE + "/v1/payments/create \\\n  -H \"Authorization: Bearer $PG_KEY\" \\\n  -H \"Content-Type: application/json\" \\\n  -d '{\"amount\":1000,\"order_id\":\"order_1001\",\"success_url\":\"https://example.com/ok\",\"cancel_url\":\"https://example.com/cancel\"}'" },
  { title: "Redirect to checkout", text: "The response contains checkout_url. Send your customer there to choose bKash, Nagad, a card and so on.", code: "{ \"payment_id\": \"PGT-…\", \"status\": \"initiated\",\n  \"checkout_url\": \"https://…/checkout?token=…\" }" },
  { title: "Handle the webhook", text: "Add an endpoint on the Webhooks page, verify PG-Signature and fulfil the order on payment.succeeded.", code: "PG-Event-Type: payment.succeeded\nPG-Signature: t=1733550000,v1=…" },
];

export const WEBHOOK_EVENTS = ["payment.created", "payment.succeeded", "payment.attempt_failed", "payment.cancelled", "payment.expired", "refund.succeeded", "refund.failed"];
