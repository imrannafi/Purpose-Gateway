import { useCallback, useEffect, useRef, useState } from "react";
import { ToastProvider, ToastStack, useToast } from "./context/ToastContext.jsx";
import { PopoverProvider, usePopoverManager } from "./context/PopoverContext.jsx";
import { AppDataProvider, useAppData } from "./context/AppDataContext.jsx";
import { RouteProvider, SECTIONS, useRoute } from "./context/RouteContext.jsx";
import { ModalHost, ModalProvider, useModal } from "./context/ModalContext.jsx";
import { ActionsProvider } from "./context/ActionsContext.jsx";
import IconSprite from "./components/ui/IconSprite.jsx";
import Sidebar from "./components/layout/Sidebar.jsx";
import Topbar from "./components/layout/Topbar.jsx";
import RowMenu from "./components/layout/RowMenu.jsx";
import DashboardView from "./views/DashboardView.jsx";
import TransactionsView from "./views/TransactionsView.jsx";
import RefundsView from "./views/RefundsView.jsx";
import ReconciliationView from "./views/ReconciliationView.jsx";
import PaymentLinksView from "./views/PaymentLinksView.jsx";
import AnalyticsView from "./views/AnalyticsView.jsx";
import PayoutsView from "./views/PayoutsView.jsx";
import PaymentMethodsView from "./views/PaymentMethodsView.jsx";
import ProfileView from "./views/ProfileView.jsx";
import SettingsView from "./views/SettingsView.jsx";
import SupportView from "./views/SupportView.jsx";

/**
 * Every view stays mounted (only the active one is shown), so form inputs,
 * filters and charts keep their state when you switch pages, as before.
 */
const VIEWS = [
  ["transactions", TransactionsView],
  ["refunds", RefundsView],
  ["reconciliation", ReconciliationView],
  ["payment-links", PaymentLinksView],
  ["analytics", AnalyticsView],
  ["payouts", PayoutsView],
  ["payment-methods", PaymentMethodsView],
  ["profile", ProfileView],
  ["settings", SettingsView],
  ["support", SupportView],
];

function AppShell() {
  const { name, tick } = useRoute();
  const { loadSession, setReady } = useAppData();
  const { toast } = useToast();
  const { isOpen: modalIsOpen, closeModal } = useModal();
  const { dismiss: dismissPopover } = usePopoverManager();
  const [range, setRange] = useState("last_30_days");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const menuBtnRef = useRef(null);
  const sidebarCloseRef = useRef(null);
  const drawerRef = useRef(false);
  drawerRef.current = drawerOpen;

  /* ---------- drawer (≤1100px) */
  const openDrawer = useCallback(() => {
    setDrawerOpen(true);
    document.body.style.overflow = "hidden";
  }, []);
  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    document.body.style.overflow = "";
  }, []);
  useEffect(() => { if (drawerOpen) sidebarCloseRef.current.focus(); }, [drawerOpen]);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1101px)");
    const onChange = (e) => { if (e.matches) closeDrawer(); };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [closeDrawer]);

  /* ---------- boot: session first, then the dashboard loads */
  useEffect(() => {
    loadSession().then(() => setReady(true)).catch((err) => {
      console.error(err);
      toast("Something went wrong loading your dashboard.", "error");
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- on every route: title, close drawer, scroll to top */
  useEffect(() => {
    document.title = (name === "dashboard" ? "Merchant Dashboard" : SECTIONS[name].title) + " · Purpose Gateway";
    closeDrawer();
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [name, tick, closeDrawer]);

  /* ---------- Escape: dialog, then popover, then drawer */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (modalIsOpen()) { closeModal(); return; }
      if (dismissPopover()) return;
      if (drawerRef.current) closeDrawer();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [modalIsOpen, closeModal, dismissPopover, closeDrawer]);

  return (
    <>
      <IconSprite />
      <div className="app" id="app">
        <Sidebar current={name} open={drawerOpen} ref={sidebarCloseRef} onClose={() => { closeDrawer(); menuBtnRef.current.focus(); }} />
        <div className="scrim" id="scrim" hidden={!drawerOpen} onClick={closeDrawer}></div>

        <main className="main" id="main">
          <Topbar ref={menuBtnRef} drawerOpen={drawerOpen} onOpenDrawer={openDrawer} range={range} onRangeChange={setRange} />
          <DashboardView active={name === "dashboard"} range={range} />
          {VIEWS.map(([key, View]) => <View key={key} active={name === key} />)}
        </main>
      </div>

      <ModalHost />
      <RowMenu />
      <ToastStack />
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <PopoverProvider>
        <RouteProvider>
          <AppDataProvider>
            <ModalProvider>
              <ActionsProvider>
                <AppShell />
              </ActionsProvider>
            </ModalProvider>
          </AppDataProvider>
        </RouteProvider>
      </PopoverProvider>
    </ToastProvider>
  );
}
