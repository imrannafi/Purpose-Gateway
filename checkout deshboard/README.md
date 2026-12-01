# Purpose Gateway: Checkout

A responsive checkout page for Purpose Gateway built with **React 18** and **Vite**.

## Run

```bash
npm install
npm run dev        # dev server at http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve the production build
```

## Structure

```
index.html                         Vite entry: meta tags, fonts, #root
src/main.jsx                       Mounts <App/> and imports the stylesheets
src/App.jsx                        Page layout: sprite, background, top bar, summary, payment, footer, success modal
src/styles/styles.css              Theme tokens, layout, order summary, stepper, inputs, responsive base
src/styles/checkout.css            Payment experience: 3D bag, method tiles, 3D card, MFS flow, wallet, group, modals
src/api/mockData.js                Mock rows shaped like the DB tables (snake_case, money in minor units)
src/api/api.js                     Service layer. The only place to change when the backend is ready
src/context/CheckoutContext.jsx    Checkout state + actions: order, wallet, providers, method, step, group lock, restart
src/context/ToastContext.jsx       Toast notifications
src/hooks/                         useModal (open/close, focus trap, Escape), useAnimatedNumber, useEnterClass (view slide-in),
                                   useReplay (replay a CSS animation class), useLatest
src/lib/                           Formatting, constants, motion helpers, provider logo loader, confetti
src/components/common/             Icon sprite, PayButton, Field, View, Modal, LogoTile, TrustList, BrandMark
src/components/layout/             Background, Topbar + AccountMenu, Footer
src/components/summary/            OrderSummary, SummaryHero + Bag3D, OrderItems, CouponForm
src/components/payment/            PaymentSection, Stepper, MethodsView (step 1), DetailsView (step 2)
  card/                            CardPanel + Card3D (flip on CVV, brand detection, Luhn)
  mobile/                          MobilePanel: provider -> account -> confirm -> provider authorization -> verify
  wallet/                          WalletPanel: balance, coverage meter, insufficient-balance handling
  group/                           GroupPanel, ContributorRow, ProviderPicker, GroupTracker (live status)
src/components/success/            SuccessModal (animated check, confetti, receipt)
public/assets/img/mfs/             Official MFS logo files (see its README)
database/                          PostgreSQL schema, seed and docs (not connected yet)
legacy/                            The original plain HTML/JS version, kept for reference
```

## Checkout flow

1. **Step 1: choose a method.** Four tiles: Card, Mobile Banking, Wallet, Group Payment. Choosing one moves straight to Step 2.
2. **Step 2: the matching payment interface.**
   - **Card:** a 3D card mirrors the number, name and expiry as you type, flips to show the CVV panel while you enter it, and turns back when you finish. Brand detection (Visa/Mastercard/AmEx), Luhn check, expiry and CVV validation. The card is tokenized in the browser (`api.tokenizeCard`) and only the token reaches the backend. 3-D Secure redirects are supported.
   - **Mobile banking:** pick a provider (11 MFS, searchable), enter the account number (Rocket needs its check digit), review the amount, then authorize on the provider's own page. OTP and PIN are entered **there**, never in this app. The backend verifies the result with the provider before success is shown.
   - **Wallet:** Purpose Wallet balance, coverage meter and balance-after-payment. If the balance is short, a notice shows the shortfall with options to split via Group Payment or choose another method.
   - **Group payment:** add 2–10 contributors (name, mobile number, provider; no email), split equally or with custom amounts. Each contributor gets their own provider payment request. Status (Pending → Accepted → Paid) is tracked per person, with collected/remaining totals and a progress ring. **Complete Payment** unlocks once the full amount is collected.
3. **Complete:** a success popup with an animated check, confetti, the amount, method and transaction ID.

## Sandbox vs live

`src/api/api.js` has `USE_MOCK = true`. In this mode a **Sandbox** banner is shown, the provider page is a clearly labelled simulated approve/decline screen, and group contributors accept and pay on a timer. Set `USE_MOCK = false` to call the real endpoints listed in `api.js`. Successful payments are never simulated in live mode.

To demo the wallet's insufficient-balance state: the mock balance is ৳92,000 against a ৳95,000 order. Apply `PURPOSE10` and the wallet covers it.

## Database

See [database/README.md](database/README.md). The frontend talks only to `src/api/api.js`. Every function there returns the same shapes the DB/API will return, so connecting the backend means setting `USE_MOCK = false`.
