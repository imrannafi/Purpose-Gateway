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

Nothing is simulated. Until a provider integration is connected, every method is
shown as **Integration pending** and no payment can be completed.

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
