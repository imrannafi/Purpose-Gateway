import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import api from "../services/api.js";
import { useToast } from "./ToastContext.jsx";

/**
 * Shared merchant data: session (merchant + user), the profile picture
 * (persisted per user in localStorage), the available balance, and
 * "versions": counters a view bumps so other views refetch
 * (e.g. a refund refreshes recent transactions and the balance).
 */
const AppDataContext = createContext(null);

const PICTURE_PATTERN = /^data:image\/(?:jpeg|png|webp);base64,/i;
export const PROFILE_PICTURE_MAX_BYTES = 1024 * 1024;
export const isValidPictureData = (value) => typeof value === "string" && PICTURE_PATTERN.test(value);
export const profilePictureKey = (user) => `pg.profilePicture.${encodeURIComponent(user.id || user.email || "current")}`;

export function AppDataProvider({ children }) {
  const { toast } = useToast();
  const [merchant, setMerchant] = useState(null);
  const [user, setUser] = useState(null);
  const [firstName, setFirstName] = useState("Imran");
  const [profilePicture, setProfilePicture] = useState(null);
  const [ready, setReady] = useState(false);
  const [balance, setBalance] = useState(null);
  const [hideBalance, setHideBalance] = useState(() => {
    try { return localStorage.getItem("pg.hideBalance") === "1"; } catch { return false; }
  });
  const [versions, setVersions] = useState({ recent: 0, transactions: 0, gateways: 0, links: 0, payouts: 0 });
  const initErrorShown = useRef(false);

  const applySession = useCallback((nextMerchant, nextUser) => {
    setMerchant(nextMerchant);
    setUser(nextUser);
    setFirstName(nextUser.full_name.split(/\s+/)[0]);
  }, []);

  const loadSession = useCallback(async () => {
    const { merchant: m, user: u } = await api.getSession();
    applySession(m, u);
    try {
      const stored = localStorage.getItem(profilePictureKey(u));
      setProfilePicture(stored && isValidPictureData(stored) && stored.length <= 1_500_000 ? stored : null);
    } catch (err) {
      console.error(err);
      setProfilePicture(null);
      toast("Couldn't load your saved profile picture.", "error");
    }
  }, [applySession, toast]);

  const loadBalance = useCallback(async () => { setBalance(await api.getBalance()); }, []);

  const toggleHideBalance = useCallback(() => {
    setHideBalance((hidden) => {
      const next = !hidden;
      try { localStorage.setItem("pg.hideBalance", next ? "1" : "0"); } catch { /* storage unavailable */ }
      return next;
    });
  }, []);

  /** Ask other views to refetch: invalidate("recent", "transactions"). */
  const invalidate = useCallback((...names) => {
    setVersions((v) => {
      const next = { ...v };
      names.forEach((n) => { next[n] = (next[n] || 0) + 1; });
      return next;
    });
  }, []);

  /** Report a failure during the initial dashboard load (shown once). */
  const reportInitError = useCallback((err) => {
    console.error(err);
    if (initErrorShown.current) return;
    initErrorShown.current = true;
    toast("Something went wrong loading your dashboard.", "error");
  }, [toast]);

  const value = useMemo(() => ({
    merchant, user, firstName, ready, setReady, loadSession, applySession,
    profilePicture, setProfilePicture,
    balance, loadBalance, hideBalance, toggleHideBalance,
    versions, invalidate, reportInitError,
  }), [merchant, user, firstName, ready, loadSession, applySession, profilePicture, balance, loadBalance, hideBalance, toggleHideBalance, versions, invalidate, reportInitError]);

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export const useAppData = () => useContext(AppDataContext);
