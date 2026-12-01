import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/** Hash routes (#transactions, #settings, …) and their page titles. */
export const SECTIONS = {
  dashboard: null,
  transactions: { title: "Transactions", sub: "Every payment that came through your gateways." },
  refunds: { title: "Refund Management", sub: "Initiate refunds, review refund reasons, and track their status." },
  reconciliation: { title: "Reconciliation Center", sub: "Compare provider statements with your internal transaction records." },
  "payment-links": { title: "Payment Links", sub: "Share a link and get paid without a website." },
  analytics: { title: "Analytics", sub: "Explore revenue trends and your payment method mix." },
  payouts: { title: "Payouts", sub: "Track withdrawals and manage where funds are sent." },
  "payment-methods": { title: "Payment Management", sub: "Connect providers and manage your payment options." },
  profile: { title: "Business Profile", sub: "Manage your business details and merchant contact information." },
  settings: { title: "Settings", sub: "Manage company, payment accounts, team access, notifications and security." },
  support: { title: "Support", sub: "Get help from our team and track your requests." },
};

const parseHash = () => {
  const key = window.location.hash.slice(1) || "dashboard";
  return key in SECTIONS ? key : "dashboard";
};

const RouteContext = createContext(null);

/**
 * `tick` increments on every route() call — including clicking the link for
 * the page you're already on — so views reload their data exactly as before.
 */
export function RouteProvider({ children }) {
  const [route, setRoute] = useState(() => ({ name: parseHash(), tick: 0 }));
  const reroute = useCallback(() => setRoute((r) => ({ name: parseHash(), tick: r.tick + 1 })), []);

  useEffect(() => {
    window.addEventListener("hashchange", reroute);
    return () => window.removeEventListener("hashchange", reroute);
  }, [reroute]);

  const navigateTo = useCallback((name) => {
    const target = "#" + name;
    if (window.location.hash === target || (!window.location.hash && target === "#dashboard")) reroute();
    else window.location.hash = target;
  }, [reroute]);

  const value = useMemo(() => ({ ...route, navigateTo }), [route, navigateTo]);
  return <RouteContext.Provider value={value}>{children}</RouteContext.Provider>;
}

export const useRoute = () => useContext(RouteContext);
