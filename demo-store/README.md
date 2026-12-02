# Nokshi Bazaar: demo store for Purpose Gateway

A small, fictional e-commerce site that integrates **Purpose Gateway** the way an
external merchant would. Built with React + Vite, with server-side API routes
that run as Vercel Functions.

## Payment flow

1. The customer adds products and clicks **Pay**.
2. `POST /api/checkout` (server) recomputes the total from the catalog, then calls
   `POST /v1/payments/create` with the store's **secret key**. The gateway returns a
   `checkout_url`.
3. The browser goes to the Purpose Gateway hosted checkout. The customer picks a
   provider (bKash, Nagad, … via the demo simulator) and pays.
4. The gateway sends the customer back to `/order/success?payment_id=…`. That page asks
   `GET /api/order?id=…`, which confirms the status with the gateway
   (`GET /v1/payments/:id`). The query string alone is never trusted.
5. The gateway also POSTs a signed webhook to `/api/webhook`. The store verifies
   the `PG-Signature` header (HMAC-SHA256 over `<t>.<raw body>`, 5-minute
   tolerance) before trusting the event.
6. `/admin` (password protected) lists the store's orders from the gateway and can
   refund them (`POST /v1/payments/:id/refunds`), which sends a `refund.succeeded` webhook.

The demo store has no database of its own: the gateway is the record of each order,
and verified webhooks are written to the function logs. A real store would update
its own orders table in `api/webhook.js`.

| Path | What it does |
|---|---|
| `api/_lib/catalog.js` | Products and server-side pricing (shared with the UI) |
| `api/_lib/gateway.js` | Merchant API client (secret key from env) |
| `api/_lib/webhook.js` | Webhook signature verification |
| `api/checkout.js` | Create payment → `checkout_url` |
| `api/order.js` | Order status for the return page |
| `api/orders.js` | Admin: list orders, refund |
| `api/webhook.js` | Signed webhook receiver |

## Set up

1. **Merchant account:** sign up in the Merchant Dashboard. Under Developers,
   create (roll) a **test** key pair and copy the secret key (`sk_test_…`). It is
   shown only once.
2. **Deploy on Vercel:** Add New → Project → import this repository → set **Root
   Directory** to `demo-store` (no spaces: Vercel function names are built from the path) (framework preset: Vite). Add these environment variables:

   | Variable | Value |
   |---|---|
   | `PG_SECRET_KEY` | your `sk_test_…` key |
   | `PG_WEBHOOK_SECRET` | the test webhook signing secret (`whsec_…`) from the Merchant Dashboard |
   | `STORE_ADMIN_PASSWORD` | any password for `/admin` |
   | `PUBLIC_BASE_URL` | optional, e.g. `https://nokshi-bazaar.vercel.app` (defaults to the request origin) |

3. Open the store, buy something, and pay with any provider on the demo simulator.

## Run locally

```bash
cd demo-store
npm install
cp .env.example .env.local   # fill in the values
npm run dev                  # http://localhost:5180
```

Locally the store uses `http://localhost` return URLs, which the gateway allows for
test keys. It sends no webhook URL, because the gateway only calls public `https` addresses.
