# Purpose Gateway — Developer Portal

A responsive developer dashboard: API keys, quick links, usage analytics, a getting-started checklist with multi-language code samples, and live system status.

Built with React 18 and Vite.

## Run it
Requires Node.js 18+.

```bash
npm install
npm run dev        # dev server with hot reload (http://localhost:5173)
npm run build      # production build → dist/
npm run preview    # serve the production build
```

`dist/` uses relative paths, so it can be hosted from any folder or static host.

## Structure
```
index.html                        Vite entry (fonts, meta, #root)
src/main.jsx                      mounts <App /> and imports the stylesheet
src/App.jsx                       page layout + providers
src/styles/styles.css             design tokens, layout, responsive breakpoints
src/data/mockData.js              seed rows shaped like the DB tables (docs, SDKs, webhooks, tutorial …)
src/api/client.js                 live data layer: Supabase queries (RLS) + the `dashboard` Edge Function
src/services/supabase.js          Supabase client (URL + publishable key, overridable via .env)
src/lib/apiReference.js           reference for the deployed REST API (corrects outdated doc rows)
src/components/auth/AuthGate.jsx  sign-in; renders the portal only for active merchant members
src/context/PortalContext.jsx     shared state + actions (keys, sandbox, language, views, drawer, popovers)
src/context/ToastContext.jsx      toast notifications (useToast)
src/hooks/                        useAsyncData, useElementSize, useMediaQuery
src/lib/                          formatting, clipboard, syntax highlighting, URL hash helpers
src/components/common/            Icon, IconSprite, HashLink, ActionButton, CopyButton, Select, Modal, CardHead, Tags
src/components/layout/            Sidebar, Promo, ProfileMenu, Topbar, SearchBar, NotificationsMenu, Footer
src/components/dashboard/         Hero, ApiKeysCard, QuickLinksCard, UsageCard, UsageChart, GettingStartedCard, CodePanel, LiveStatusCard
src/components/modals/            TutorialModal, ViewModal
src/components/views/             Docs, Keys, Webhooks, SDKs, Support, Account, Settings, Sign out (+ viewMeta / registry)
database/schema.sql               PostgreSQL schema (not connected yet)
database/seed.sql                 demo data
database/README.md                ERD, table dictionary, UI → data mapping
legacy/                           the previous plain-HTML version, kept for reference (safe to delete)
```

To add a page to the view modal: create a component in `src/components/views/`, register it in `registry.js`, and add its title to `viewMeta.js`. Any `<HashLink href="#name">` then opens it.

## Data
The portal reads and writes the shared Purpose Gateway Supabase database, the same one used by the
Merchant, Admin and Checkout dashboards. Sign in with a Merchant Dashboard account.

| UI | Source |
| --- | --- |
| Profile, organization | `profiles`, `merchant_members`, `merchants` (merchant from `user_preferences.active_merchant_id`, else a role that can manage keys) |
| Preferences | `user_preferences` (sandbox mode, code language, usage range) |
| API keys | `api_keys` (owner/admin/developer). Generate/roll via `dashboard` → `POST /keys`. Secret keys are shown **once** and kept in memory only |
| Usage overview | `api_usage_daily` for the current environment (filled by the API request-log trigger) |
| Live status | `system_services`, `service_uptime_daily` (uptime shows "—" until uptime rows exist) |
| Getting started | `onboarding_steps`, `user_onboarding_progress` |
| Notifications | `notifications` + live alerts (failing webhook endpoints, no API keys) |
| Docs, search, code samples, SDKs, tutorial | `doc_categories`, `doc_articles`, `api_endpoints`, `code_samples`, `sdk_libraries`, `tutorials` |
| Try in Sandbox | `dashboard` → `POST /payments` (a real test-mode payment; returns its checkout URL) |
| Webhooks | `webhook_endpoints`, `webhook_deliveries`; create / enable / disable, signing secret reveal / rotate and test events via the `dashboard` Edge Function |
| Support | `support_tickets`, `support_ticket_messages` |

Older documentation rows that still describe the draft API (`api.purposegateway.com`, `POST /pay`) are corrected at
read time from `src/lib/apiReference.js`. To fix them in the database too, apply
`supabase/migrations/20261207000100_developer_docs.sql`.

Optional `.env` (see `.env.example`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
