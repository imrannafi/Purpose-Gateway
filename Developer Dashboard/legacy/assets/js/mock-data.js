/**
 * Seed data — shaped exactly like the rows/views defined in database/schema.sql.
 * Field names are snake_case to match the database columns, so when the real
 * backend is connected the API can return the same shapes and the UI keeps working.
 *
 * api.js copies this into a local store (localStorage) on first load, and every
 * change the user makes is saved there. "Settings → Reset demo data" restores it.
 */
(function () {
  "use strict";

  // Deterministic pseudo-random generator so charts look the same on every load.
  function seeded(seed) {
    return function () {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
  }

  // 30-day curve, hand-tuned to mirror the design (values = requests, millions).
  var base30 = [4.6, 3.6, 4.9, 6.3, 5.6, 4.4, 3.9, 3.3, 3.6, 4.6, 5.3, 5.9, 5.4, 4.9, 6.4, 7.9, 9.3, 9.6, 8.6, 8.4, 9.4, 10.6, 12.5, 11.6, 10.8, 10.4, 11.4, 12.4, 12.1, 11.3];

  function dayRows(values, endIso) {
    var end = new Date(endIso + "T00:00:00Z");
    return values.map(function (v, i) {
      var d = new Date(end);
      d.setUTCDate(end.getUTCDate() - (values.length - 1 - i));
      return { usage_date: d.toISOString().slice(0, 10), total_requests: Math.round(v * 1e6) };
    });
  }

  var rnd = seeded(42);
  var base90 = [];
  for (var i = 0; i < 60; i++) {
    base90.push(+(3 + i * 0.03 + Math.sin(i / 4) * 1.4 + rnd() * 0.8).toFixed(2));
  }
  base90 = base90.concat(base30);

  var API = "https://api.purposegateway.com";

  window.PG_MOCK = {
    current_user: {
      id: "6f1c2a10-0b4e-4a8f-9a51-1c2d3e4f5a01",
      full_name: "Imran Un Nafi",
      email: "imran@example.com",
      role: "developer",
      role_label: "Developer",
      avatar_url: null,
      organization: { id: "a9d6b3c2-1111-4c4c-8e8e-000000000001", name: "Purpose Demo Store" }
    },

    session: { signed_in: true },

    user_preferences: { sandbox_mode: true, default_code_language: "curl", default_usage_range: "30d" },

    api_keys: [
      {
        id: "k_live_01", name: "Live API Key", environment: "live", key_type: "publishable",
        status: "active", key_prefix: "pk_live_", last_four: "9f3a",
        // Full token is ONLY returned once at creation time in production; kept locally here.
        mock_token: "pk_live_51PgWq8LxD2nR7tYz4KcV9f3a",
        last_used_at: "2026-11-17T08:12:00Z", created_at: "2026-03-02T10:00:00Z"
      },
      {
        id: "k_test_01", name: "Test API Key", environment: "test", key_type: "publishable",
        status: "active", key_prefix: "pk_test_", last_four: "2b7e",
        mock_token: "pk_test_51PgWq8LxD2nR7tYz4KcV2b7e",
        last_used_at: "2026-11-17T09:40:00Z", created_at: "2026-03-02T10:00:00Z"
      }
    ],

    // view: v_api_usage_summary
    usage_summary: {
      "7d":  { total_requests: 2980000,  success_rate: 99.92, avg_response_ms: 1100, error_rate: 0.08 },
      "30d": { total_requests: 12500000, success_rate: 99.9,  avg_response_ms: 1200, error_rate: 0.1 },
      "90d": { total_requests: 33800000, success_rate: 99.86, avg_response_ms: 1250, error_rate: 0.14 }
    },

    // table: api_usage_daily (aggregated)
    usage_daily: {
      "7d": dayRows(base30.slice(-7), "2026-11-30"),
      "30d": dayRows(base30, "2026-11-30"),
      "90d": dayRows(base90, "2026-11-30")
    },

    // tables: services + latest service_status_checks
    services: [
      { id: 1, name: "Payment Processing", slug: "payment-processing", current_status: "operational" },
      { id: 2, name: "API Services", slug: "api", current_status: "operational" },
      { id: 3, name: "Webhooks", slug: "webhooks", current_status: "operational" },
      { id: 4, name: "Dashboard", slug: "dashboard", current_status: "operational" }
    ],
    uptime_30d: 99.99,

    // tables: onboarding_steps + user_onboarding_progress
    onboarding: [
      { step_key: "read_docs", position: 1, title: "Read the Documentation", description: "Explore our comprehensive API docs.", completed: true },
      { step_key: "get_keys", position: 2, title: "Get Your API Keys", description: "Generate keys from your dashboard.", completed: true },
      { step_key: "first_request", position: 3, title: "Make Your First Request", description: "Try our APIs and see the magic.", completed: false }
    ],

    // table: notifications
    notifications: [
      { id: "n1", type: "warning", title: "Webhook delivery failing", body: "https://shop.example.com/hooks returned 500 — retrying (3/8).", link: "webhooks", is_read: false, created_at: "2026-11-17T09:02:00Z" },
      { id: "n2", type: "info", title: "Node.js SDK v2.4.0 released", body: "Adds idempotency helpers and Nagad tokenization.", link: "sdks", is_read: false, created_at: "2026-11-16T15:30:00Z" },
      { id: "n3", type: "success", title: "First sandbox payment", body: "Your test key processed its first bKash payment.", link: "keys", is_read: false, created_at: "2026-11-15T11:10:00Z" }
    ],

    // table: webhook_endpoints (+ latest webhook_deliveries)
    webhook_event_types: ["payment.succeeded", "payment.failed", "payment.pending", "refund.succeeded", "refund.failed"],
    webhooks: [
      {
        id: "we_01", environment: "live", url: "https://shop.example.com/hooks", description: "Order fulfilment",
        enabled_events: ["payment.succeeded", "payment.failed"], status: "enabled", consecutive_failures: 3,
        signing_secret: "whsec_7Hq2LmXc9VbN4pRt8KsWz1Ye", created_at: "2026-06-11T08:30:00Z",
        deliveries: [
          { id: "wd_03", event_type: "payment.succeeded", status: "failed", response_status: 500, duration_ms: 812, created_at: "2026-11-17T09:02:00Z" },
          { id: "wd_02", event_type: "payment.succeeded", status: "failed", response_status: 500, duration_ms: 790, created_at: "2026-11-17T08:47:00Z" },
          { id: "wd_01", event_type: "payment.failed", status: "delivered", response_status: 200, duration_ms: 143, created_at: "2026-11-16T19:20:00Z" }
        ]
      }
    ],

    // table: support_tickets (+ support_ticket_messages)
    support_tickets: [],

    // table: sdk_libraries
    sdk_libraries: [
      { language: "node", display_name: "Node.js", package_name: "@purposegateway/node", latest_version: "2.4.0", install_command: "npm install @purposegateway/node", repository_url: "https://github.com/purposegateway/purposegateway-node" },
      { language: "python", display_name: "Python", package_name: "purposegateway", latest_version: "1.9.2", install_command: "pip install purposegateway", repository_url: "https://github.com/purposegateway/purposegateway-python" },
      { language: "php", display_name: "PHP", package_name: "purposegateway/purposegateway-php", latest_version: "1.6.0", install_command: "composer require purposegateway/purposegateway-php", repository_url: "https://github.com/purposegateway/purposegateway-php" }
    ],

    // table: tutorials — set video_url to a real video to play it instead of the guided walkthrough.
    tutorial: {
      title: "Accept your first payment in 5 minutes",
      description: "Create keys, send a sandbox payment and handle the webhook.",
      video_url: null,
      chapters: [
        { title: "Grab your test key", text: "Copy the Test API Key from the dashboard. Test keys start with pk_test_ and never move real money.", code: "export PG_KEY=pk_test_…" },
        { title: "Create a payment", text: "POST /pay with an amount in poisha, the currency and a payment method.", code: 'curl -X POST ' + API + '/pay \\\n  -H "Authorization: Bearer $PG_KEY" \\\n  -d \'{"amount":1000,"currency":"BDT","method":"bkash"}\'' },
        { title: "Redirect to checkout", text: "The response contains a checkout_url. Send your customer there to approve the payment.", code: '{ "id": "pay_test_…", "status": "pending",\n  "checkout_url": "https://pay.purposegateway.com/c/…" }' },
        { title: "Handle the webhook", text: "Register an endpoint under Webhooks. Verify the PG-Signature header, then fulfil the order on payment.succeeded.", code: 'if (event.type === "payment.succeeded") {\n  await fulfilOrder(event.data.object.metadata.order_id);\n}' },
        { title: "Go live", text: "Swap the test key for your live key. Everything else stays the same.", code: "export PG_KEY=pk_live_…" }
      ]
    },

    // tables: doc_categories + doc_articles + api_endpoints (also the search index)
    doc_categories: ["Getting Started", "Payments", "Webhooks", "Payment Methods"],
    docs: [
      {
        slug: "auth", category: "Getting Started", kind: "guide", title: "Authentication", summary: "Bearer tokens & key types",
        blocks: [
          { p: "Every request is authenticated with an API key sent as a Bearer token in the `Authorization` header. Requests without a valid key return `401`." },
          { code: 'curl ' + API + '/payments \\\n  -H "Authorization: Bearer {{KEY}}"' },
          { h: "Key types" },
          { table: { head: ["Prefix", "Environment", "Use"], rows: [
            ["pk_test_", "Sandbox", "Development and automated tests. No real money moves."],
            ["pk_live_", "Live", "Production payments. Available after account verification."],
            ["sk_test_ / sk_live_", "Either", "Secret keys for server-side calls such as refunds. Never ship them to a browser or app."]
          ] } },
          { h: "Keeping keys safe" },
          { ul: ["Store keys in environment variables, not in source control.", "Roll a key straight away from API Keys → View All if it is exposed.", "Use test keys everywhere except your production server."] }
        ]
      },
      {
        slug: "idempotency", category: "Getting Started", kind: "guide", title: "Idempotent requests", summary: "Safely retry POST requests",
        blocks: [
          { p: "Networks fail. Send an `Idempotency-Key` header with every POST so a retried request never creates a second payment." },
          { code: 'curl -X POST ' + API + '/pay \\\n  -H "Authorization: Bearer {{KEY}}" \\\n  -H "Idempotency-Key: order_8412" \\\n  -d \'{"amount":1000,"currency":"BDT","method":"bkash"}\'' },
          { ul: ["Keys are scoped to your account and environment, and kept for 24 hours.", "Re-sending the same key with the same body returns the original response.", "Re-sending the same key with a different body returns `409 idempotency_conflict`."] }
        ]
      },
      {
        slug: "errors", category: "Getting Started", kind: "guide", title: "Error codes", summary: "HTTP status & error objects",
        blocks: [
          { p: "Purpose Gateway uses conventional HTTP status codes. Every error has a JSON body with a machine-readable `code` and the `request_id` to quote to support." },
          { code: '{\n  "error": {\n    "type": "invalid_request_error",\n    "code": "amount_too_small",\n    "message": "amount must be at least 1000 for bkash",\n    "param": "amount",\n    "request_id": "req_9Fh2kQ"\n  }\n}' },
          { table: { head: ["Status", "Meaning"], rows: [
            ["400", "Validation failed. Check `param` and `message`."],
            ["401", "Missing or invalid API key."],
            ["402", "The payment was declined by the provider."],
            ["404", "The resource does not exist in this environment."],
            ["409", "Idempotency conflict."],
            ["429", "Rate limited. Retry after the `Retry-After` header."],
            ["5xx", "Our side. Safe to retry with the same idempotency key."]
          ] } }
        ]
      },
      {
        slug: "rate-limits", category: "Getting Started", kind: "guide", title: "Rate limits", summary: "Quotas and retry strategy",
        blocks: [
          { p: "Live keys may send 100 requests per second and test keys 25. Every response tells you where you stand." },
          { table: { head: ["Header", "Description"], rows: [
            ["X-RateLimit-Limit", "Requests allowed per second for this key."],
            ["X-RateLimit-Remaining", "Requests left in the current window."],
            ["Retry-After", "Seconds to wait. Sent only with `429`."]
          ] } },
          { p: "On `429`, wait for `Retry-After`, then retry with exponential backoff and jitter." }
        ]
      },
      {
        slug: "payments-create", category: "Payments", kind: "endpoint", method: "POST", path: "/pay", title: "Create a payment", summary: "Start a new payment",
        blocks: [
          { p: "Creates a payment and returns a `checkout_url` where the customer completes it with the chosen method." },
          { h: "Body parameters" },
          { table: { head: ["Name", "Type", "Description"], rows: [
            ["amount", "integer · required", "Amount in poisha (1000 = BDT 10.00). Minimum 1000 for wallets, 100 for cards."],
            ["currency", "string · required", "Three-letter ISO code. Only `BDT` today."],
            ["method", "string · required", "`bkash`, `nagad`, `rocket`, `visa` or `mastercard`."],
            ["customer", "string", "An existing customer ID (`cus_…`)."],
            ["metadata", "object", "Up to 20 key-value pairs, echoed back in webhooks."],
            ["return_url", "string", "Where the customer lands after paying."]
          ] } },
          { h: "Request" },
          { code: 'curl -X POST ' + API + '/pay \\\n  -H "Authorization: Bearer {{KEY}}" \\\n  -H "Content-Type: application/json" \\\n  -d \'{"amount":1000,"currency":"BDT","method":"bkash"}\'' },
          { h: "Response" },
          { code: '{\n  "id": "pay_test_8sK2mQ7xLp",\n  "status": "pending",\n  "amount": 1000,\n  "currency": "BDT",\n  "method": "bkash",\n  "checkout_url": "https://pay.purposegateway.com/c/8sK2mQ7xLp",\n  "created_at": "2026-11-17T09:40:12Z"\n}' }
        ]
      },
      {
        slug: "payments-get", category: "Payments", kind: "endpoint", method: "GET", path: "/payments/{id}", title: "Retrieve a payment", summary: "Fetch one payment",
        blocks: [
          { p: "Returns a payment by its ID. Use it to confirm the final status after the customer returns from checkout." },
          { code: 'curl ' + API + '/payments/pay_test_8sK2mQ7xLp \\\n  -H "Authorization: Bearer {{KEY}}"' },
          { h: "Statuses" },
          { table: { head: ["Status", "Meaning"], rows: [
            ["pending", "Waiting for the customer to approve."],
            ["succeeded", "Funds captured."],
            ["failed", "Declined or abandoned. See `failure_code`."],
            ["refunded / partially_refunded", "One or more refunds were issued."]
          ] } }
        ]
      },
      {
        slug: "payments-list", category: "Payments", kind: "endpoint", method: "GET", path: "/payments", title: "List payments", summary: "Paginated payment history",
        blocks: [
          { p: "Returns payments newest first. Results are cursor-paginated." },
          { table: { head: ["Query", "Type", "Description"], rows: [
            ["limit", "integer", "1–100. Defaults to 20."],
            ["starting_after", "string", "A payment ID. Returns the page after it."],
            ["status", "string", "Filter by status."],
            ["created[gte]", "timestamp", "Only payments created at or after this time."]
          ] } },
          { code: 'curl "' + API + '/payments?limit=10&status=succeeded" \\\n  -H "Authorization: Bearer {{KEY}}"' }
        ]
      },
      {
        slug: "refunds-create", category: "Payments", kind: "endpoint", method: "POST", path: "/refunds", title: "Create a refund", summary: "Refund all or part of a payment",
        blocks: [
          { p: "Refunds a succeeded payment. Omit `amount` to refund the remaining balance. Requires a secret key." },
          { table: { head: ["Name", "Type", "Description"], rows: [
            ["payment", "string · required", "The payment ID to refund."],
            ["amount", "integer", "Amount in poisha. Defaults to the full remaining amount."],
            ["reason", "string", "`requested_by_customer`, `duplicate` or `fraudulent`."]
          ] } },
          { code: 'curl -X POST ' + API + '/refunds \\\n  -H "Authorization: Bearer sk_test_…" \\\n  -d \'{"payment":"pay_test_8sK2mQ7xLp","amount":500}\'' }
        ]
      },
      {
        slug: "webhooks-create", category: "Webhooks", kind: "endpoint", method: "POST", path: "/webhook_endpoints", title: "Register webhook endpoint", summary: "Receive events over HTTPS",
        blocks: [
          { p: "Registers a URL to receive events. The response includes the signing `secret`, shown only once. You can also manage endpoints from Webhooks in the sidebar." },
          { table: { head: ["Name", "Type", "Description"], rows: [
            ["url", "string · required", "An HTTPS URL that accepts POST requests."],
            ["enabled_events", "string[]", "Event types to send, or `[\"*\"]` for all."],
            ["description", "string", "A note for your team."]
          ] } },
          { code: 'curl -X POST ' + API + '/webhook_endpoints \\\n  -H "Authorization: Bearer sk_test_…" \\\n  -d \'{"url":"https://shop.example.com/hooks","enabled_events":["payment.succeeded"]}\'' }
        ]
      },
      {
        slug: "webhook-signatures", category: "Webhooks", kind: "guide", title: "Webhook signatures", summary: "Verify event authenticity",
        blocks: [
          { p: "Each delivery carries a `PG-Signature` header of the form `t=<timestamp>,v1=<signature>`. The signature is an HMAC-SHA256 of `<timestamp>.<raw body>` using your endpoint's signing secret." },
          { code: 'import crypto from "node:crypto";\n\nfunction verify(rawBody, header, secret) {\n  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.split("=")));\n  const expected = crypto.createHmac("sha256", secret).update(t + "." + rawBody).digest("hex");\n  const fresh = Math.abs(Date.now() / 1000 - Number(t)) < 300;\n  return fresh && crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(expected));\n}' },
          { ul: ["Use the raw request body, before any JSON parsing.", "Reject events older than 5 minutes to block replays.", "Respond with 2xx within 10 seconds. Failed deliveries are retried up to 8 times with backoff."] }
        ]
      },
      {
        slug: "bkash", category: "Payment Methods", kind: "guide", title: "bKash integration", summary: "Mobile financial services",
        blocks: [
          { p: "Create a payment with `method: \"bkash\"`, redirect the customer to `checkout_url`, and wait for `payment.succeeded`." },
          { h: "Sandbox wallets" },
          { table: { head: ["Wallet", "OTP", "PIN", "Result"], rows: [
            ["01700000001", "123456", "12121", "Succeeds"],
            ["01700000002", "123456", "12121", "Insufficient balance"]
          ] } },
          { p: "Minimum amount is 1000 poisha (BDT 10)." }
        ]
      },
      {
        slug: "nagad", category: "Payment Methods", kind: "guide", title: "Nagad integration", summary: "Mobile financial services",
        blocks: [
          { p: "Use `method: \"nagad\"`. The flow is the same as bKash: redirect to `checkout_url` and listen for webhooks. Node.js SDK v2.4.0 adds Nagad tokenization for repeat customers." },
          { table: { head: ["Wallet", "OTP", "Result"], rows: [["01800000001", "123456", "Succeeds"], ["01800000002", "123456", "Declined"]] } }
        ]
      },
      {
        slug: "rocket", category: "Payment Methods", kind: "guide", title: "Rocket integration", summary: "Mobile financial services",
        blocks: [
          { p: "Use `method: \"rocket\"`. Rocket confirmations can take up to 60 seconds, so rely on the webhook rather than the redirect." },
          { table: { head: ["Wallet", "PIN", "Result"], rows: [["019000000011", "1234", "Succeeds"], ["019000000022", "1234", "Times out"]] } }
        ]
      },
      {
        slug: "cards", category: "Payment Methods", kind: "guide", title: "Card payments (Visa / Mastercard)", summary: "3-D Secure & tokenization",
        blocks: [
          { p: "Use `method: \"visa\"` or `\"mastercard\"`. Hosted checkout handles 3-D Secure automatically; card numbers never touch your servers." },
          { h: "Test cards" },
          { table: { head: ["Number", "Result"], rows: [
            ["4242 4242 4242 4242", "Visa · succeeds"],
            ["4000 0000 0000 0002", "Visa · declined"],
            ["5555 5555 5555 4444", "Mastercard · succeeds"],
            ["4000 0000 0000 3220", "Visa · requires 3-D Secure"]
          ] } },
          { p: "Use any future expiry date and any 3-digit CVC." }
        ]
      }
    ],

    // table: code_samples — {{KEY}} is replaced at render time.
    code_samples: {
      curl: [
        'curl -X POST https://api.purposegateway.com/pay \\',
        '  -H "Authorization: Bearer {{KEY}}" \\',
        '  -H "Content-Type: application/json" \\',
        "  -d '{",
        '    "amount": 1000,',
        '    "currency": "BDT",',
        '    "method": "bKash"',
        "  }'"
      ].join("\n"),
      node: [
        'import PurposeGateway from "@purposegateway/node";',
        "",
        'const pg = new PurposeGateway("{{KEY}}");',
        "",
        "const payment = await pg.payments.create({",
        "  amount: 1000,",
        '  currency: "BDT",',
        '  method: "bKash",',
        "});",
        "",
        "console.log(payment.id);"
      ].join("\n"),
      python: [
        "import purposegateway",
        "",
        'client = purposegateway.Client("{{KEY}}")',
        "",
        "payment = client.payments.create(",
        "    amount=1000,",
        '    currency="BDT",',
        '    method="bKash",',
        ")",
        "",
        "print(payment.id)"
      ].join("\n"),
      php: [
        "<?php",
        '$client = new \\PurposeGateway\\Client("{{KEY}}");',
        "",
        "$payment = $client->payments->create([",
        '    "amount"   => 1000,',
        '    "currency" => "BDT",',
        '    "method"   => "bKash",',
        "]);",
        "",
        "echo $payment->id;"
      ].join("\n")
    }
  };
})();
