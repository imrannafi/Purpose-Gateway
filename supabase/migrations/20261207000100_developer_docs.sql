-- =====================================================================
-- Developer portal content for the deployed REST API (supabase/functions/api).
-- The seeded docs described the pre-launch draft API (api.purposegateway.com,
-- POST /pay, publishable-key auth). This brings api_endpoints, code_samples and
-- doc_articles in line with the real API. Generated from
-- "Developer Dashboard/src/lib/apiReference.js". Safe to re-run.
-- The portal already corrects outdated rows at read time, so this is optional.
-- =====================================================================
BEGIN;

INSERT INTO public.api_endpoints (operation_id, method, path, summary, description, category_id)
VALUES ($pg$payments.create$pg$, $pg$POST$pg$::http_method, $pg$/v1/payments/create$pg$, $pg$Create a payment$pg$, $pg$Creates a payment and returns a hosted `checkout_url`. Redirect your customer there to pay; the outcome is sent to your webhook endpoints.

## Body

| Field | Type | Notes |
| --- | --- | --- |
| `amount` | number | Required. BDT, up to 2 decimals (10 – 1,000,000). |
| `currency` | string | Optional. Only `BDT`. |
| `order_id` | string | Required. Your reference, max 64 characters. |
| `success_url` | string | Required. https (http://localhost allowed with test keys). |
| `cancel_url` | string | Required. Same rules as `success_url`. |
| `description` | string | Optional, max 255 characters. |
| `customer` | object | Optional `name`, `email`, `phone`. |
| `webhook_url` | string | Optional per-payment webhook target (https). |
| `metadata` | object | Optional, up to 20 string/number/boolean values. |

## Example

```
curl -X POST https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments/create \
  -H "Authorization: Bearer {{KEY}}" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order_1001" \
  -d '{
  "amount": 1000,
  "currency": "BDT",
  "order_id": "order_1001",
  "description": "Order #1001",
  "success_url": "https://example.com/checkout/success",
  "cancel_url": "https://example.com/checkout/cancel",
  "customer": { "name": "Rahim Ahmed", "phone": "+8801700000000" }
}'
```

## Response `201`

```
{
  "success": true,
  "payment_id": "PGT-100245",
  "status": "initiated",
  "checkout_url": "https://…/checkout?token=…",
  "idempotent_replay": false,
  "payment": { "payment_id": "PGT-100245", "amount": 1000, "currency": "BDT", "status": "initiated", … }
}
```$pg$,
        (SELECT id FROM public.doc_categories WHERE slug = 'payments'))
ON CONFLICT (operation_id) DO UPDATE SET method = EXCLUDED.method, path = EXCLUDED.path, summary = EXCLUDED.summary,
  description = EXCLUDED.description, updated_at = now();

INSERT INTO public.api_endpoints (operation_id, method, path, summary, description, category_id)
VALUES ($pg$payments.get$pg$, $pg$GET$pg$::http_method, $pg$/v1/payments/{payment_id}$pg$, $pg$Retrieve a payment$pg$, $pg$Returns the current state of a payment, including its status, amount and refunds.

## Example

```
curl -X GET https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments/PGT-100245 \
  -H "Authorization: Bearer {{KEY}}"
```$pg$,
        (SELECT id FROM public.doc_categories WHERE slug = 'payments'))
ON CONFLICT (operation_id) DO UPDATE SET method = EXCLUDED.method, path = EXCLUDED.path, summary = EXCLUDED.summary,
  description = EXCLUDED.description, updated_at = now();

INSERT INTO public.api_endpoints (operation_id, method, path, summary, description, category_id)
VALUES ($pg$payments.list$pg$, $pg$GET$pg$::http_method, $pg$/v1/payments$pg$, $pg$List payments$pg$, $pg$Returns your most recent payments for the key's environment, newest first.

## Example

```
curl -X GET https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments \
  -H "Authorization: Bearer {{KEY}}"
```$pg$,
        (SELECT id FROM public.doc_categories WHERE slug = 'payments'))
ON CONFLICT (operation_id) DO UPDATE SET method = EXCLUDED.method, path = EXCLUDED.path, summary = EXCLUDED.summary,
  description = EXCLUDED.description, updated_at = now();

INSERT INTO public.api_endpoints (operation_id, method, path, summary, description, category_id)
VALUES ($pg$refunds.create$pg$, $pg$POST$pg$::http_method, $pg$/v1/payments/{payment_id}/refunds$pg$, $pg$Refund a payment$pg$, $pg$Refunds a succeeded payment in full or in part. Omit `amount` to refund the remaining balance.

## Body

| Field | Type | Notes |
| --- | --- | --- |
| `amount` | number | Optional. Defaults to the refundable balance. |
| `reason` | string | Optional: `requested_by_customer`, `duplicate`, `fraudulent`, `other`. |

## Example

```
curl -X POST https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments/PGT-100245/refunds \
  -H "Authorization: Bearer {{KEY}}" \
  -H "Content-Type: application/json" \
  -d '{ "amount": 500, "reason": "requested_by_customer" }'
```$pg$,
        (SELECT id FROM public.doc_categories WHERE slug = 'payments'))
ON CONFLICT (operation_id) DO UPDATE SET method = EXCLUDED.method, path = EXCLUDED.path, summary = EXCLUDED.summary,
  description = EXCLUDED.description, updated_at = now();

INSERT INTO public.api_endpoints (operation_id, method, path, summary, description, category_id)
VALUES ($pg$payments.cancel$pg$, $pg$POST$pg$::http_method, $pg$/v1/payments/{payment_id}/cancel$pg$, $pg$Cancel a payment$pg$, $pg$Cancels a payment that has not been paid yet.

## Example

```
curl -X POST https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments/PGT-100245/cancel \
  -H "Authorization: Bearer {{KEY}}"
```$pg$,
        (SELECT id FROM public.doc_categories WHERE slug = 'payments'))
ON CONFLICT (operation_id) DO UPDATE SET method = EXCLUDED.method, path = EXCLUDED.path, summary = EXCLUDED.summary,
  description = EXCLUDED.description, updated_at = now();

INSERT INTO public.api_endpoints (operation_id, method, path, summary, description, category_id)
VALUES ($pg$payments.verify$pg$, $pg$POST$pg$::http_method, $pg$/v1/payments/{payment_id}/verify$pg$, $pg$Verify a payment$pg$, $pg$Re-checks the latest attempt directly with the payment provider and returns the updated payment.

## Example

```
curl -X POST https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments/PGT-100245/verify \
  -H "Authorization: Bearer {{KEY}}"
```$pg$,
        (SELECT id FROM public.doc_categories WHERE slug = 'payments'))
ON CONFLICT (operation_id) DO UPDATE SET method = EXCLUDED.method, path = EXCLUDED.path, summary = EXCLUDED.summary,
  description = EXCLUDED.description, updated_at = now();

INSERT INTO public.api_endpoints (operation_id, method, path, summary, description, category_id)
VALUES ($pg$webhooks.create$pg$, $pg$POST$pg$::http_method, $pg$/v1/webhooks/test$pg$, $pg$Send a test webhook$pg$, $pg$Webhook endpoints are registered from the **Webhooks** page of this portal. This endpoint sends a signed `webhook.test` event to your enabled endpoints (or to `url` if given).

## Example

```
curl -X POST https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/webhooks/test \
  -H "Authorization: Bearer {{KEY}}"
```$pg$,
        (SELECT id FROM public.doc_categories WHERE slug = 'webhooks'))
ON CONFLICT (operation_id) DO UPDATE SET method = EXCLUDED.method, path = EXCLUDED.path, summary = EXCLUDED.summary,
  description = EXCLUDED.description, updated_at = now();

INSERT INTO public.code_samples (endpoint_id, language, label, code, position)
SELECT id, 'curl'::code_language, 'cURL', $pg$curl -X POST https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments/create \
  -H "Authorization: Bearer {{KEY}}" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: order_1001" \
  -d '{
  "amount": 1000,
  "currency": "BDT",
  "order_id": "order_1001",
  "description": "Order #1001",
  "success_url": "https://example.com/checkout/success",
  "cancel_url": "https://example.com/checkout/cancel",
  "customer": { "name": "Rahim Ahmed", "phone": "+8801700000000" }
}'$pg$, 0 FROM public.api_endpoints WHERE operation_id = 'payments.create'
ON CONFLICT (endpoint_id, language) DO UPDATE SET code = EXCLUDED.code, label = EXCLUDED.label, updated_at = now();

INSERT INTO public.code_samples (endpoint_id, language, label, code, position)
SELECT id, 'node'::code_language, 'Node.js', $pg$const res = await fetch("https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments/create", {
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
console.log(payment.payment_id, payment.checkout_url);$pg$, 1 FROM public.api_endpoints WHERE operation_id = 'payments.create'
ON CONFLICT (endpoint_id, language) DO UPDATE SET code = EXCLUDED.code, label = EXCLUDED.label, updated_at = now();

INSERT INTO public.code_samples (endpoint_id, language, label, code, position)
SELECT id, 'python'::code_language, 'Python', $pg$import requests

res = requests.post(
    "https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments/create",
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
print(payment["payment_id"], payment["checkout_url"])$pg$, 2 FROM public.api_endpoints WHERE operation_id = 'payments.create'
ON CONFLICT (endpoint_id, language) DO UPDATE SET code = EXCLUDED.code, label = EXCLUDED.label, updated_at = now();

INSERT INTO public.code_samples (endpoint_id, language, label, code, position)
SELECT id, 'php'::code_language, 'PHP', $pg$<?php
$ch = curl_init("https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api/v1/payments/create");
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
echo $payment["payment_id"] . " " . $payment["checkout_url"];$pg$, 3 FROM public.api_endpoints WHERE operation_id = 'payments.create'
ON CONFLICT (endpoint_id, language) DO UPDATE SET code = EXCLUDED.code, label = EXCLUDED.label, updated_at = now();

UPDATE public.doc_articles SET body_markdown = $pg$Every request to the REST API is authenticated with your **secret key**, sent as a Bearer token.

```
Authorization: Bearer {{KEY}}
```

## Key types

| Key | Prefix | Use |
| --- | --- | --- |
| Secret | `sk_test_` / `sk_live_` | Server-side API calls. Never put it in a browser, app or repository. |
| Publishable | `pk_test_` / `pk_live_` | Identifies your account in client code. The REST API rejects it. |

- Test keys work only in the sandbox and never move real money.
- Live keys can be used once Purpose Gateway approves live mode for your business.
- A secret key is shown **once**, when it is generated. If you lose it, roll the keys on the **API Keys** page; the old keys stop working immediately.

Base URL: `https://afxkblqmnburvqmjgffk.supabase.co/functions/v1/api`$pg$, updated_at = now() WHERE slug = $pg$auth$pg$;

UPDATE public.doc_articles SET body_markdown = $pg$Send an `Idempotency-Key` header with `POST /v1/payments/create` so a retried request never creates a second payment.

```
Idempotency-Key: order_1001
```

- Keys are 8–128 characters: letters, digits and `. _ : -`.
- Replaying the same key with the same body returns the original payment with `"idempotent_replay": true`.
- Reusing a key with a different body returns `409 idempotency_conflict`.
- While the first request is still running, a replay returns `409 idempotency_in_progress`; retry after a short delay.$pg$, updated_at = now() WHERE slug = $pg$idempotency$pg$;

UPDATE public.doc_articles SET body_markdown = $pg$Errors use conventional HTTP status codes and a JSON body:

```
{
  "success": false,
  "error": { "code": "validation_error", "message": "amount must be at least 10 BDT.", "details": { "field": "amount" } },
  "request_id": "req_…"
}
```

| Status | Codes | Meaning |
| --- | --- | --- |
| 400 | `invalid_json` | The body is not valid JSON. |
| 401 | `missing_api_key` · `invalid_api_key` · `api_key_revoked` · `publishable_key_not_allowed` | Send an active secret key as `Authorization: Bearer sk_…`. |
| 403 | `live_mode_disabled` · `merchant_inactive` · `ip_not_allowed` | The key or account cannot be used for this request. |
| 404 | `payment_not_found` · `not_found` | No such payment for this key's environment. |
| 409 | `payment_not_cancellable` · `payment_not_refundable` · `idempotency_conflict` · `idempotency_in_progress` | The request conflicts with the payment's current state. |
| 413 | `payload_too_large` | The body exceeds 64 KB. |
| 422 | `validation_error` | A field is missing or invalid; `error.details.field` names it. |
| 5xx | `internal_error` · `database_error` · `refund_failed` | Retry with exponential backoff and the same Idempotency-Key. |

Quote the `request_id` when you contact support.$pg$, updated_at = now() WHERE slug = $pg$errors$pg$;

UPDATE public.doc_articles SET body_markdown = $pg$Requests are logged per API key and appear in **API Usage Overview** on this portal.

- There is no fixed per-key request quota today. Keep traffic reasonable and avoid tight polling loops; rely on webhooks for payment outcomes.
- Retry `5xx` responses and network errors with exponential backoff (for example 1 s, 2 s, 4 s), reusing the same `Idempotency-Key`.
- Do not retry `4xx` responses without fixing the request.$pg$, updated_at = now() WHERE slug = $pg$rate-limits$pg$;

UPDATE public.doc_articles SET body_markdown = $pg$Every webhook is a `POST` with a JSON body and these headers:

| Header | Value |
| --- | --- |
| `PG-Event-Id` | Unique event id (`evt_…`). Use it to ignore duplicates. |
| `PG-Event-Type` | For example `payment.succeeded`. |
| `PG-Delivery-Attempt` | 1 for the first attempt; retries increase it. |
| `PG-Signature` | `t=<unix seconds>,v1=<hex HMAC-SHA256>` |

To verify, compute HMAC-SHA256 of `<t>.<raw body>` with your environment's signing secret (reveal it on the **Webhooks** page) and compare it with `v1` in constant time. Reject events whose `t` is more than 5 minutes old.

```
import crypto from "node:crypto";

export function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const expected = crypto.createHmac("sha256", secret).update(t + "." + rawBody).digest("hex");
  const fresh = Math.abs(Date.now() / 1000 - Number(t)) < 300;
  return fresh && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}
```

Respond with any `2xx` status within 8 seconds. Failed deliveries are retried with backoff.

Events: `payment.created`, `payment.succeeded`, `payment.attempt_failed`, `payment.cancelled`, `payment.expired`, `refund.succeeded`, `refund.failed`.$pg$, updated_at = now() WHERE slug = $pg$webhook-signatures$pg$;

UPDATE public.doc_articles SET body_markdown = $pg$bKash is offered on the hosted checkout page. You do not choose the method in the API: create a payment, redirect the customer to `checkout_url`, and they pick bKash there.

- Amounts are in BDT (minimum 10, maximum 1,000,000).
- In the sandbox the provider is simulated, so you can test success and failure without a real wallet.
- The final result arrives as a `payment.succeeded` or `payment.attempt_failed` webhook.$pg$, updated_at = now() WHERE slug = $pg$bkash$pg$;

UPDATE public.doc_articles SET body_markdown = $pg$Nagad is offered on the hosted checkout page. Create a payment, redirect the customer to `checkout_url`, and they choose Nagad there.

- In the sandbox the provider is simulated.
- Listen for `payment.succeeded` / `payment.attempt_failed` webhooks rather than relying on the redirect.$pg$, updated_at = now() WHERE slug = $pg$nagad$pg$;

UPDATE public.doc_articles SET body_markdown = $pg$Rocket is offered on the hosted checkout page. Create a payment, redirect the customer to `checkout_url`, and they choose Rocket there.

- In the sandbox the provider is simulated.
- Confirm the outcome with webhooks or `GET /v1/payments/{payment_id}`.$pg$, updated_at = now() WHERE slug = $pg$rocket$pg$;

UPDATE public.doc_articles SET body_markdown = $pg$Visa, Mastercard and American Express are offered on the hosted checkout page, so card data never touches your servers.

- In the sandbox, use the test cards shown on the checkout page.
- Card payments can be refunded with `POST /v1/payments/{payment_id}/refunds`.$pg$, updated_at = now() WHERE slug = $pg$cards$pg$;

COMMIT;
