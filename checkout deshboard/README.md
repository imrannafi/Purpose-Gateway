# Purpose Gateway: Hosted Checkout

The page customers land on after clicking **Pay Now** on a merchant's website.
Built with **React 18** and **Vite**, deployed on Vercel at
https://checkoutdeshboard.vercel.app.

## How it works

1. The merchant's server creates a payment with its secret key
   (`POST /functions/v1/api/v1/payments/create`) and receives a `checkout_url`
   like `https://checkoutdeshboard.vercel.app/checkout/cs_test_…`.
2. The customer is redirected there. No account or login is needed.
3. This app reads the session from the public **checkout** Edge Function using
   only the unguessable token in the URL, and shows the merchant, items, amount
   (BDT) and the payment methods that are actually available.
4. Paying sends the customer to the provider's own secure page (OTP / PIN / card
   details are entered there, never here). On return (`?return=1`) the server
   verifies the payment with the provider before anything is shown as paid.
5. Final states (paid, cancelled, expired) send the customer back to the
   merchant's `success_url` / `cancel_url`.

## Demo provider integrations (university showcase)

The 11 mobile-banking providers (bKash, Nagad, Rocket, Upay, Tap, SureCash,
OK Wallet, mCash, MyCash, FirstCash, CellFin) are connected through **demo
adapters** (`supabase/functions/_shared/demo_provider.ts`). Purpose Gateway has
no merchant accounts with these providers, so in step 4 the customer goes to the
**demo payment simulator** at `/demo-pay/dpay_…` instead of the real provider:

- It is labelled as a demo on every screen and is not affiliated with the providers.
- It shows a demo verification code ("Demo SMS") and never asks for a real PIN or OTP.
- The customer can **approve**, **cancel**, or simulate **insufficient balance** /
  **limit exceeded**. Three wrong codes cancel the attempt.
- The outcome is sent to the gateway like a provider IPN. The gateway then verifies
  it server-to-server (`verifyPayment`), updates the payment and sends the
  merchant's signed webhook (`payment.succeeded` / `payment.attempt_failed`).
- Refunds (`POST /v1/payments/:id/refunds`) are confirmed by the demo adapter.

The other methods are demo integrations too:

- **Card** (Visa, Mastercard, Amex) via the demo card processor. Only these test
  cards are accepted, and only their last 4 digits leave the browser:
  `4242 4242 4242 4242` (approved), `5555 5555 5555 4444` (approved),
  `3782 822463 10005` (approved), `4000 0000 0000 0002` (declined),
  `4000 0000 0000 9995` (insufficient funds). Any future expiry and any CVV work.
- **Purpose Wallet** with a demo balance of ৳50,000. Larger payments are declined.
- **Group payment:** the order is split equally between the customer and 1–4
  friends. Each person gets a private link (`/group/gp_…`) and pays their share with
  any mobile-banking provider. The payment succeeds once every share is collected.
  Google Pay and Apple Pay stay **Integration pending**: there is no demo for real
  third-party wallet brands.

Demo adapters work with **test keys only** (set the Edge Function secret
`DEMO_PROVIDERS_LIVE=true` to allow them with live keys). To replace a demo provider with a real
integration, register a real adapter under the same code in
`supabase/functions/_shared/providers.ts`.

## Configuration

| Variable | Where | Value |
|---|---|---|
| `VITE_SUPABASE_URL` | Vercel (Preview + Production) and `.env.local` | `https://afxkblqmnburvqmjgffk.supabase.co` |

No keys are needed: the checkout function is public and token-based.
`vercel.json` rewrites every path to `index.html` so `/checkout/<token>` deep links work.

## Run locally

```bash
cp .env.example .env.local
npm install
npm run dev        # http://localhost:5173  (open /checkout/<token> from a test payment)
npm run build
```

## Structure

```
src/api/api.js                  Client for the public checkout Edge Function
src/context/CheckoutContext.jsx Session state, polling, cancel, provider hand-over
src/components/summary/         Merchant, items, amount
src/components/payment/         Stepper, methods (with availability), card + mobile panels, status view
src/components/success/         Success popup (only after provider-verified success)
legacy/                         The original plain HTML/JS version (reference only)
```

Backend source: `../supabase/functions/checkout` and `../supabase/migrations`.
