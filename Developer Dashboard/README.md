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
src/api/client.js                 data-access layer: every UI read/write goes through here (saved to localStorage)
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

## Features
- Sidebar becomes an off-canvas drawer at ≤1024px. Layouts adapt at 1280 / 860 / 720 / 600 / 380px.
- Copy API keys and code samples. Code tabs for cURL, Node.js, Python and PHP, with syntax highlighting and arrow-key navigation.
- Sandbox Mode toggle switches the code samples between test and live keys.
- "Try in Sandbox" simulates a request and completes onboarding step 3.
- Interactive usage chart: hover or touch to inspect a day, and switch between 7, 30 and 90 days. It redraws on resize.
- Docs and endpoint search with ⌘K / Ctrl+K, keyboard navigation and match highlighting.
- Notifications dropdown (click to open the related page and mark it read), profile menu and toasts.
- **API Documentation**: guides and endpoint reference with copyable samples. Search results open the matching article. Deep links work, e.g. `#docs/payments-create`.
- **API Keys → View All**: reveal, copy or roll keys. Rolling updates the key card and the code samples.
- **Webhooks**: add endpoints per environment, reveal, copy or rotate signing secrets, delete endpoints, and send a real test event (POSTed from the browser) with a delivery log.
- **SDK & Libraries**: install commands, source links, and a jump to each language's code sample.
- **Support**: open tickets, reply, and mark them resolved.
- **Account / Settings / Sign out**: edit your profile; set the default sandbox mode, code language and usage range; reset the demo data; sign out and back in.
- **Watch Tutorial**: a step-by-step walkthrough with play/pause and step controls. Set `tutorial.video_url` to play a real video instead.
- All changes persist in `localStorage` until **Settings → Reset demo data**.
- Accessible: semantic landmarks, ARIA states, focus styles, Escape handling and `prefers-reduced-motion`.

## Connecting the database (next phase)
See [database/README.md](database/README.md). In short: apply `schema.sql`, build the endpoints listed in the "UI → data mapping" table, then set `USE_MOCK = false` in `src/api/client.js`.
