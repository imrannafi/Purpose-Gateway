import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api } from "../api/client";
import { setHash, parseHash } from "../lib/hash";
import { useToast } from "./ToastContext";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { VIEW_META, isRoutable } from "../components/views/viewMeta";

const PortalContext = createContext(null);

export function usePortal() {
  return useContext(PortalContext);
}

export const DRAWER_QUERY = "(max-width: 1024px)";

/** Global dashboard state + the actions components use to change it. */
export function PortalProvider({ children }) {
  const toast = useToast();

  // data
  const [user, setUser] = useState(null);
  const [notifications, setNotifications] = useState(null);
  const [steps, setStepsState] = useState({ list: [], justCompleted: null });
  const [status, setStatus] = useState(null);
  const [keys, setKeys] = useState(null);
  const [samples, setSamples] = useState({});
  const [sandbox, setSandbox] = useState(true);
  const [lang, setLang] = useState("curl");
  const [range, setRange] = useState("30d");
  const [ready, setReady] = useState(false);

  // ui
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [popover, setPopover] = useState(null); // "notif" | "profile" | null
  const [navActive, setNavActive] = useState("#portal");
  const [view, setView] = useState(null); // { name, arg, seq }
  const [tutorialOpen, setTutorialOpen] = useState(false);

  const refs = {
    menuBtn: useRef(null),
    sidebarClose: useRef(null),
    tutorialBtn: useRef(null),
    searchInput: useRef(null)
  };

  // Refs mirror state that event handlers registered once need to read.
  const stepsRef = useRef(steps.list);
  stepsRef.current = steps.list;
  const navActiveRef = useRef(navActive);
  navActiveRef.current = navActive;
  const drawerOpenRef = useRef(drawerOpen);
  drawerOpenRef.current = drawerOpen;
  const viewState = useRef({ open: null, locked: false, navBefore: null, lastFocus: null, seq: 0 });

  /* ---------- onboarding ---------- */
  const setSteps = useCallback((list, justCompleted) => setStepsState({ list, justCompleted: justCompleted || null }), []);

  const completeStep = useCallback((stepKey) => {
    const s = stepsRef.current.find((x) => x.step_key === stepKey);
    if (!s || s.completed) return Promise.resolve();
    return api.completeOnboardingStep(stepKey).then((list) => setSteps(list, stepKey));
  }, [setSteps]);

  /* ---------- drawer & popovers ---------- */
  const setDrawer = useCallback((open) => setDrawerOpen(open), []);
  const isDrawerMode = useMediaQuery(DRAWER_QUERY, useCallback((matches) => { if (!matches) setDrawerOpen(false); }, []));

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    if (!drawerOpen) return undefined;
    const t = setTimeout(() => refs.sidebarClose.current && refs.sidebarClose.current.focus(), 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen]);

  const togglePopover = useCallback((name, force) => {
    setPopover((cur) => {
      const willOpen = force !== undefined ? force : cur !== name;
      return willOpen ? name : cur === name ? null : cur;
    });
  }, []);
  const closePopover = useCallback(() => setPopover(null), []);

  /* ---------- views ---------- */
  const openView = useCallback((name, arg, navHash) => {
    const meta = VIEW_META[name];
    const vs = viewState.current;
    if (!meta || vs.locked) return;
    setPopover(null);
    setDrawerOpen(false);
    if (!vs.open) { vs.navBefore = navActiveRef.current; vs.lastFocus = document.activeElement; }
    if (navHash) setNavActive(navHash);
    vs.open = name;
    vs.locked = !!meta.locked;
    setView({ name, arg: arg || null, seq: ++vs.seq });
    if (!meta.hidden) setHash(name + (arg ? "/" + arg : ""));
  }, []);

  const closeView = useCallback(() => {
    const vs = viewState.current;
    if (!vs.open || vs.locked) return;
    vs.open = null;
    vs.seq++;
    setView(null);
    setHash("");
    setNavActive(vs.navBefore);
    if (vs.lastFocus && vs.lastFocus.focus) vs.lastFocus.focus();
  }, []);

  const unlockView = useCallback(() => { viewState.current.locked = false; }, []);

  const routeHash = useCallback(() => {
    const { name, arg } = parseHash();
    if (isRoutable(name) && name !== viewState.current.open) openView(name, arg);
  }, [openView]);

  /** Shared handler for every in-page "#…" link (nav, tiles, footer, menus). */
  const navigate = useCallback((hash, { view: viewName, isNav } = {}) => {
    const id = hash.slice(1);
    const name = viewName || id;
    const target = id && document.getElementById(id);
    setPopover(null);
    // Links without an on-page section (Docs, Webhooks, SDKs, Support, Account…) open their view.
    if (isRoutable(name) && (viewName || !target)) {
      openView(name, null, isNav ? hash : null);
      return;
    }
    if (isNav) {
      setNavActive(hash);
      if (window.matchMedia(DRAWER_QUERY).matches) setDrawerOpen(false);
    }
    if (target) target.scrollIntoView({ behavior: "smooth", block: hash === "#portal" ? "start" : "center" });
  }, [openView]);

  /* ---------- keys & code ---------- */
  // The REST API authenticates with the secret key of the active environment.
  const currentKey = useCallback(() => {
    const envKeys = (keys || []).filter((k) => k.environment === (sandbox ? "test" : "live"));
    return envKeys.find((k) => k.key_type === "secret") || envKeys[0];
  }, [keys, sandbox]);

  /* {{KEY}} → masked prefix on screen; the full secret is copied only when it was
     generated in this session (secret keys are shown once), otherwise a placeholder. */
  const fillKey = useCallback((src, reveal) => {
    const k = currentKey();
    const placeholder = sandbox ? "YOUR_TEST_SECRET_KEY" : "YOUR_LIVE_SECRET_KEY";
    return src.replace(/\{\{KEY\}\}/g, !k ? placeholder : reveal ? (k.token || placeholder) : k.key_prefix + "•••");
  }, [currentKey, sandbox]);

  const toggleSandbox = useCallback((on) => {
    setSandbox(on);
    api.updatePreferences({ sandbox_mode: on }).catch(() => toast("Couldn't save Sandbox Mode to your profile", "error"));
    toast(on ? "Sandbox mode on — requests use your test key" : "Sandbox mode off — samples now use your live key");
  }, [toast]);

  const applyPreferences = useCallback((p) => {
    setSandbox(!!p.sandbox_mode);
    if (p.default_code_language && samples[p.default_code_language]) setLang(p.default_code_language);
    if (p.default_usage_range) setRange(p.default_usage_range);
  }, [samples]);

  const firstName = user ? user.full_name.split(/\s+/)[0] : "";

  /* ---------- init ---------- */
  useEffect(() => {
    let alive = true;
    const guard = (fn) => (v) => { if (alive) fn(v); };

    const warn = (what) => (err) => { console.error(err); if (alive) toast("Couldn't load " + what, "error"); };
    api.getCurrentUser().then(guard(setUser)).catch(warn("your profile"));
    api.getNotifications().then(guard(setNotifications)).catch((err) => { console.error(err); if (alive) setNotifications([]); });
    api.getOnboarding().then(guard((s) => setSteps(s))).catch(warn("onboarding progress"));
    api.getServiceStatus().then(guard(setStatus)).catch((err) => { console.error(err); if (alive) setStatus({ services: [], uptime_30d: null }); });

    const loaded = Promise.all([api.getPreferences(), api.getApiKeys(), api.getCodeSamples()]).then(guard((res) => {
      setSandbox(!!res[0].sandbox_mode);
      setKeys(res[1]);
      setSamples(res[2]);
      setLang(res[0].default_code_language || "curl");
      if (res[0].default_usage_range) setRange(res[0].default_usage_range);
      setReady(true);
    })).catch((err) => { console.error(err); if (alive) toast("Failed to load dashboard data", "error"); });

    loaded.then(() => { if (alive) routeHash(); });

    // Live updates: new notifications and webhook endpoint changes refresh the bell.
    let timer = null;
    const unsubscribe = api.subscribe(() => {
      clearTimeout(timer);
      timer = setTimeout(() => { api.getNotifications().then(guard(setNotifications)).catch(() => {}); }, 600);
    });

    window.addEventListener("hashchange", routeHash);
    return () => { alive = false; clearTimeout(timer); unsubscribe(); window.removeEventListener("hashchange", routeHash); };
  }, [toast, setSteps, openView, routeHash]);

  /* ---------- global keys: Escape closes popovers and the drawer ---------- */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setPopover(null);
      if (drawerOpenRef.current) {
        setDrawerOpen(false);
        if (refs.menuBtn.current) refs.menuBtn.current.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = {
    // data
    user, setUser, notifications, setNotifications, steps, setSteps, completeStep, status,
    keys, setKeys, samples, sandbox, toggleSandbox, lang, setLang, range, setRange, ready,
    currentKey, fillKey, applyPreferences, firstName,
    // ui
    refs, drawerOpen, setDrawer, isDrawerMode, popover, togglePopover, closePopover,
    navActive, navigate, view, openView, closeView, unlockView,
    tutorialOpen, setTutorialOpen
  };

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}
