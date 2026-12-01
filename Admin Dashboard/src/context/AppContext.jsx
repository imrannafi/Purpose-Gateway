import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { DEFAULT_DISPLAY_SETTINGS, setDisplaySettings } from '../lib/format.js';
import { rangeToPeriod, periodToRange } from '../lib/labels.js';

const AppContext = createContext(null);

const INITIAL_REFRESH = { kpis: 0, providers: 0, charts: 0, risk: 0, notifications: 0, alerts: 0, audit: 0 };

export function AppProvider({ children }) {
  /* ---------- toast ---------- */
  const [toastState, setToastState] = useState({ message: '', visible: false });
  const toastTimer = useRef();
  const toast = useCallback((message) => {
    setToastState({ message, visible: true });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastState((current) => ({ ...current, visible: false })), 2600);
  }, []);
  /** Returns a catch handler that logs the error and shows a toast. */
  const reportError = useCallback((message) => (error) => { console.error(error); toast(message); }, [toast]);

  /* ---------- admin display settings ---------- */
  const [settings, setSettingsState] = useState(DEFAULT_DISPLAY_SETTINGS);
  const setSettings = useCallback((next) => {
    setDisplaySettings(next); // update formatters synchronously, before the re-render
    setSettingsState(next);
  }, []);

  /* ---------- dashboard range / chart period (always kept in sync) ---------- */
  const [range, setRangeState] = useState('30d');
  const [chartPeriod, setChartPeriodState] = useState('month');
  const setRange = useCallback((value) => { setRangeState(value); setChartPeriodState(rangeToPeriod(value)); }, []);
  const setChartPeriod = useCallback((value) => { setChartPeriodState(value); setRangeState(periodToRange(value)); }, []);

  /* ---------- theme ---------- */
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'light');
  const toggleTheme = useCallback(() => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    // Set the attribute synchronously so charts read the new CSS variables on re-render.
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('pg-theme', next); } catch (e) { /* storage unavailable */ }
    setTheme(next);
  }, []);

  /* ---------- shell state shared by several views ---------- */
  const [ready, setReady] = useState(false); // true once boot (settings + profile) has finished
  const [adminProfile, setAdminProfile] = useState(null);
  const [riskBadge, setRiskBadge] = useState(3);
  const [systemHealth, setSystemHealth] = useState(null);
  const [refreshKeys, setRefreshKeys] = useState(INITIAL_REFRESH);
  const refresh = useCallback((...keys) => {
    setRefreshKeys((current) => keys.reduce((next, key) => ({ ...next, [key]: next[key] + 1 }), current));
  }, []);

  /* ---------- menus & drawer ---------- */
  const [openMenu, setOpenMenu] = useState(null); // { id, trigger }
  const closeMenus = useCallback(() => setOpenMenu(null), []);
  const toggleMenu = useCallback((id, trigger = id) => {
    setOpenMenu((current) => (current && current.id === id ? null : { id, trigger }));
  }, []);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const setDrawer = useCallback((open) => {
    setDrawerOpen(open);
    document.body.style.overflow = open ? 'hidden' : '';
  }, []);

  const value = useMemo(() => ({
    toast, toastState, reportError,
    settings, setSettings,
    range, chartPeriod, setRange, setChartPeriod,
    theme, toggleTheme,
    ready, setReady,
    adminProfile, setAdminProfile,
    riskBadge, setRiskBadge,
    systemHealth, setSystemHealth,
    refreshKeys, refresh,
    openMenu, toggleMenu, closeMenus,
    drawerOpen, setDrawer,
  }), [toast, toastState, reportError, settings, setSettings, range, chartPeriod, setRange, setChartPeriod, theme, toggleTheme,
    ready, adminProfile, riskBadge, systemHealth, refreshKeys, refresh, openMenu, toggleMenu, closeMenus, drawerOpen, setDrawer]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside <AppProvider>');
  return context;
}
