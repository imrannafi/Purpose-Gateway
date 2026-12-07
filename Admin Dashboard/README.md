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
  main.jsx                     Mounts <App /> inside <AuthGate> and <AppProvider />
  App.jsx                      App shell, hash routing, boot sequence, global listeners
  styles/styles.css            Design tokens, components, light/dark themes, responsive breakpoints
  services/supabase.js         Supabase client (URL + publishable key, overridable via .env)
  services/dataService.js      Live data layer over Supabase: the ONLY data source for the UI
  components/auth/AuthGate.jsx Sign-in; renders the app only for active rows in public.admin_users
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
database/                      Original schema design notes (the live schema is in ../supabase)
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

## Data

The dashboard is connected to the shared Purpose Gateway Supabase database (the same one used by the
Merchant, Developer and Checkout dashboards). Platform admins see every merchant and both environments;
access is enforced by row-level security (`private.is_admin()`).

**First admin.** Sign up through any dashboard, then run once in the Supabase SQL editor:

```sql
insert into public.admin_users (profile_id, role_id, status)
select p.id, r.id, 'active' from public.profiles p, public.roles r
where p.email = 'you@example.com' and r.name = 'super_admin';
```

Further admins are added from **Admin User & Role Management** (the person needs an account first).

Notes:
- Settings that have no dedicated table (routing failover, merchant limits, reconciliation batches,
  alert preferences, admin access restrictions) are stored in `system_settings`.
- Provider credentials are never sent to the browser; they are managed server-side.
- Server CPU/memory metrics are not collected, so System Monitor shows service health, API latency,
  webhook deliveries and payment attempts instead.
- Risk signals (repeated failures, duplicate payments, unusual amounts/frequency) are scanned in the
  browser while an admin has the dashboard open, and saved to `risk_alerts`.
- Dashboard widgets refresh live (Supabase Realtime) when payments, refunds, merchants or webhook
  deliveries change.

Optional `.env`: `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
