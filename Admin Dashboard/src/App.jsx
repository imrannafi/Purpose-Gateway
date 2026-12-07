import { useCallback, useEffect, useRef, useState } from 'react';
import IconSprite from './components/common/IconSprite.jsx';
import Sidebar from './components/layout/Sidebar.jsx';
import Topbar from './components/layout/Topbar.jsx';
import Toast from './components/layout/Toast.jsx';
import Dashboard from './pages/dashboard/Dashboard.jsx';
import ModulePlaceholder from './pages/ModulePlaceholder.jsx';
import MerchantManagement from './pages/MerchantManagement.jsx';
import ProviderManagement from './pages/ProviderManagement.jsx';
import SmartRouting from './pages/SmartRouting.jsx';
import FinancialManagement from './pages/FinancialManagement.jsx';
import ReconciliationManagement from './pages/ReconciliationManagement.jsx';
import RefundManagement from './pages/RefundManagement.jsx';
import TransactionMonitoring from './pages/TransactionMonitoring.jsx';
import RiskManagement from './pages/RiskManagement.jsx';
import SystemMonitor from './pages/SystemMonitor.jsx';
import AdminUserManagement from './pages/AdminUserManagement.jsx';
import SecurityCenter from './pages/SecurityCenter.jsx';
import AlertManagement from './pages/AlertManagement.jsx';
import AdminProfile from './pages/AdminProfile.jsx';
import AdminSettings from './pages/AdminSettings.jsx';
import DataService from './services/dataService.js';
import { supabase } from './services/supabase.js';
import { useApp } from './context/AppContext.jsx';
import { sessionState } from './state/sessionState.js';
import { PAGE_TITLES } from './lib/labels.js';

/* Hash route → module page component. The wrapper id matches the original markup. */
const MODULE_PAGES = {
  merchants: { id: 'merchantManagement', Component: MerchantManagement },
  providers: { id: 'providerManagement', Component: ProviderManagement },
  routing: { id: 'smartRoutingManagement', Component: SmartRouting },
  finance: { id: 'financialManagement', Component: FinancialManagement },
  reconciliation: { id: 'reconciliationManagement', Component: ReconciliationManagement },
  refunds: { id: 'refundManagement', Component: RefundManagement },
  transactions: { id: 'transactionMonitoring', Component: TransactionMonitoring },
  risk: { id: 'riskManagement', Component: RiskManagement },
  monitor: { id: 'systemMonitor', Component: SystemMonitor },
  'admin-users': { id: 'adminUserManagement', Component: AdminUserManagement },
  audit: { id: 'auditManagement', Component: SecurityCenter },
  alerts: { id: 'alertManagement', Component: AlertManagement },
  profile: { id: 'adminProfileManagement', Component: AdminProfile },
  settings: { id: 'adminSettingsManagement', Component: AdminSettings },
};

let booted = false; // guards the one-time boot sequence (React StrictMode runs effects twice in development)

export default function App() {
  const { toast, reportError, setSettings, setRange, settings, setAdminProfile, setReady, refresh, setDrawer, closeMenus } = useApp();
  const [page, setPage] = useState(null); // null until boot finishes → dashboard markup is shown
  const currentPageRef = useRef(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const route = useCallback(() => {
    const next = (window.location.hash || '#dashboard').slice(1);
    if (next === 'logout') {
      window.history.replaceState(null, '', '#dashboard');
      DataService.recordAdminAuthEvent('logout')
        .catch((error) => console.error('Unable to record admin sign-out', error))
        .finally(() => {
          supabase.auth.signOut().catch((error) => {
            console.error(error);
            toast('Unable to sign out; please try again');
          });
        });
      return;
    }
    const previousPage = currentPageRef.current;
    currentPageRef.current = next;
    if (previousPage === 'risk' && next !== 'risk') sessionState.riskDetailId = null;
    const isDash = next === 'dashboard' || !PAGE_TITLES[next];
    setPage(next);
    document.title = `${isDash ? 'Dashboard' : PAGE_TITLES[next]} · Purpose Gateway Admin`;
    if (isDash && previousPage && previousPage !== next) refresh('audit');
    setDrawer(false);
    closeMenus();
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }, [toast, refresh, setDrawer, closeMenus]);

  // Global listeners: hash routing, closing menus on outside click, Escape, drawer reset on desktop.
  useEffect(() => {
    const onKeyDown = (event) => { if (event.key === 'Escape') { closeMenus(); setDrawer(false); } };
    const desktop = window.matchMedia('(min-width: 1025px)');
    const onDesktop = (event) => { if (event.matches) setDrawer(false); };
    window.addEventListener('hashchange', route);
    document.addEventListener('click', closeMenus);
    document.addEventListener('keydown', onKeyDown);
    desktop.addEventListener('change', onDesktop);
    return () => {
      window.removeEventListener('hashchange', route);
      document.removeEventListener('click', closeMenus);
      document.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change', onDesktop);
    };
  }, [route, closeMenus, setDrawer]);

  // Live updates: new payments, refunds, merchants and webhook deliveries refresh the dashboard widgets.
  useEffect(() => {
    let timer = null;
    const unsubscribe = DataService.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => refresh('kpis', 'providers', 'charts', 'notifications', 'risk', 'audit'), 800);
    });
    return () => { clearTimeout(timer); unsubscribe(); };
  }, [refresh]);

  // Boot: load saved display settings and the signed-in admin's profile, then route.
  useEffect(() => {
    if (booted) return;
    booted = true;
    (async () => {
      try {
        const saved = await DataService.getAdminSettings();
        setSettings(saved.settings);
        setRange(saved.settings.defaultRange);
      } catch (error) {
        console.error(error);
        setRange(settingsRef.current.defaultRange);
        toast('Unable to load saved preferences; using default display settings');
      }
      setAdminProfile(await DataService.getMyAdminProfile());
      route();
      setReady(true);
    })().catch(reportError('Failed to load dashboard data'));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isDash = page === null || page === 'dashboard' || !PAGE_TITLES[page];
  const modulePage = !isDash ? MODULE_PAGES[page] : null;

  return (
    <>
      <IconSprite />
      <div className="app" id="app">
        <Sidebar activePage={isDash ? 'dashboard' : page} />
        <ScrimOverlay />
        <main className="main">
          <Topbar />
          <Dashboard hidden={!isDash} />
          <section className="view" id="view-module" hidden={isDash}>
            {modulePage && <div id={modulePage.id}><modulePage.Component /></div>}
            {!isDash && !modulePage && <ModulePlaceholder page={page} />}
          </section>
        </main>
      </div>
      <Toast />
    </>
  );
}

function ScrimOverlay() {
  const { drawerOpen, setDrawer } = useApp();
  return <div className="scrim" id="scrim" hidden={!drawerOpen} onClick={() => setDrawer(false)} />;
}
