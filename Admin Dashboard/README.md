# Purpose Gateway: Admin Dashboard

A responsive admin panel for the Purpose Gateway payment platform, built with **React 18** and **Vite**.

## Run it

```bash
npm install
npm run dev        # development server with hot reload (http://localhost:5173)
npm run build      # production build → dist/
npm run preview    # serve the production build locally
```

## Structure

```
index.html                     Vite entry: fonts, pre-paint theme script, #root
src/
  main.jsx                     Mounts <App /> inside <AppProvider />
  App.jsx                      App shell, hash routing, boot sequence, global listeners
  styles/styles.css            Design tokens, components, light/dark themes, responsive breakpoints
  services/dataService.js      Data service: the ONLY data source for the UI (mock now, API later)
  context/AppContext.jsx       Shared state: toast, theme, display settings, dashboard range,
                               admin identity, menus, mobile drawer, dashboard refresh signals
  state/sessionState.js        Module filters / open dialogs remembered for the session
  hooks/                       usePageData (module page snapshots), useAsync (dashboard widgets), useEscape
  lib/                         Formatters, status labels, CSV helpers, profile helpers
  components/
    common/                    Icon + IconSprite, ProviderLogo, Dialog, SummaryCard, Skeleton, EmptyRow
    charts/AreaChart.jsx       Dependency-free SVG area chart with hover tooltip
    layout/                    Sidebar, Topbar, GlobalSearch, NotificationsMenu, Dropdown, Toast
  pages/
    dashboard/                 Dashboard view split into widgets (KPIs, provider health, charts, …)
    *.jsx                      One component per module (merchants, providers, routing, finance,
                               reconciliation, refunds, transactions, risk, monitor, admin users,
                               security center, alerts, profile, settings)
database/                      Database architecture (not connected yet), see database/README.md
legacy-static/                 The original plain HTML/CSS/JS version, kept for reference
```

## Features

- Closely matches the reference design: KPI cards, provider health, transaction analytics chart, smart
  routing flow, merchant stats, risk alerts, recent activity and audit logs
- **Responsive:** 4-column desktop → 2×2 on laptops → off-canvas sidebar on tablets → single column on phones.
  On phones the audit table becomes stacked cards.
- Light and dark themes (follows the OS setting, remembers your choice)
- Global search (`Ctrl/⌘ + K`) with keyboard navigation
- Notifications, profile menu, date-range and chart-period filters
- Hash routing (`#merchants`, `#providers`, …) for all sidebar modules
- Accessible: semantic landmarks, focus rings, ARIA on menus, `prefers-reduced-motion` respected

## Connecting the database (Phase 2)

1. Apply `database/schema.sql` and `database/seed.sql` to PostgreSQL 15+.
2. Implement the endpoints in `database/API_CONTRACT.md`.
3. In `src/services/dataService.js`, set `USE_MOCK = false` and set `API_BASE`.

The full plan is in [database/README.md](database/README.md).
