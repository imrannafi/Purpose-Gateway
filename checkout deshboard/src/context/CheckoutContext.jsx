/* Hosted checkout state: the payment session loaded from Purpose Gateway
   (merchant, amount, methods, status), the current step/view, and the
   actions a guest customer can take (choose a method, pay via the provider's
   hosted page, cancel). Statuses always come from the server. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import checkoutApi, { isConfigured, isProviderReturn, tokenFromUrl } from "../api/api.js";
import { reducedMotion } from "../lib/motion.js";
import { useLatest } from "../hooks/useLatest.js";
import { useToast } from "./ToastContext.jsx";

const CheckoutContext = createContext(null);
const NO_SHOWS = { card: 0, mobile: 0, wallet: 0, group: 0 };
// UI method keys → server payment method codes
const SERVER_CODE = { card: "card", mobile: "mobile_banking", wallet: "wallet", group: "group" };
export const OPEN_STATUSES = ["initiated", "pending", "requires_action"];
const POLL_MS = 5000;

export function CheckoutProvider({ children }) {
  const toast = useToast();
  const payRef = useRef(null);
  const token = useMemo(() => tokenFromUrl(), []);

  // phase: no_session | loading | verifying | ready | error
  const [phase, setPhase] = useState(!isConfigured ? "error" : token ? "loading" : "no_session");
  const [error, setError] = useState(!isConfigured ? { code: "not_configured", message: "Checkout is not configured." } : null);
  const [session, setSession] = useState(null);

  const [method, setMethod] = useState(null);
  const [marked, setMarked] = useState(null);
  const [view, setView] = useState({ name: "methods", dir: "forward" });
  const [showSeq, setShowSeq] = useState(NO_SHOWS);
  const [titleFocusSeq, setTitleFocusSeq] = useState(0);
  const [success, setSuccess] = useState(null);
  const [celebrate, setCelebrate] = useState(false);
  const [busy, setBusy] = useState(false);

  const live = useLatest({ session });
  const payment = session?.payment ?? null;
  const isOpen = !!payment && OPEN_STATUSES.includes(payment.status);
  const step = !payment ? 1 : payment.status === "succeeded" ? 3 : view.name === "details" ? 2 : 1;

  const applySession = useCallback((s) => {
    const prev = live.current.session?.payment?.status;
    setSession(s);
    setPhase("ready");
    if (s.payment.status === "succeeded" && prev !== "succeeded") setSuccess({ seq: Date.now() });
  }, [live]);

  const load = useCallback(async ({ verify = false } = {}) => {
    try {
      const s = verify ? await checkoutApi.verifyReturn(token) : await checkoutApi.getSession(token);
      applySession(s);
      return s;
    } catch (e) {
      if (!live.current.session) { setError({ code: e.code, message: e.message }); setPhase("error"); }
      return null;
    }
  }, [token, applySession, live]);

  // Initial load; coming back from a provider triggers server-side verification.
  const started = useRef(false);
  useEffect(() => {
    if (!token || !isConfigured || started.current) return;
    started.current = true;
    if (isProviderReturn()) {
      setPhase("verifying");
      load({ verify: true }).finally(() => window.history.replaceState(null, "", window.location.pathname));
    } else {
      load();
    }
  }, [token, load]);

  // Keep the status fresh while the payment is open (merchant cancel, expiry, provider result).
  useEffect(() => {
    if (!isOpen) return;
    const id = setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS);
    return () => clearInterval(id);
  }, [isOpen, load]);

  /** Server availability for a UI method key ("card" | "mobile" | "wallet" | "group"). */
  const methodInfo = useCallback((key) => session?.methods?.find((m) => m.code === SERVER_CODE[key]) ?? null, [session]);

  const openDetails = useCallback((m, { scroll = true } = {}) => {
    if (!methodInfo(m)?.available) return;
    setMethod(m);
    setMarked(m);
    setShowSeq((s) => ({ ...s, [m]: s[m] + 1 }));
    setView((v) => (v.name === "details" ? v : { name: "details", dir: "forward" }));
    if (scroll && window.innerWidth <= 1100) payRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  }, [methodInfo]);

  const chooseMethod = useCallback((m) => {
    if (!methodInfo(m)?.available) return;
    setMarked(m);
    setTimeout(() => openDetails(m), reducedMotion() ? 0 : 380);
  }, [methodInfo, openDetails]);

  const backToMethods = useCallback(() => {
    setView((v) => (v.name === "methods" ? v : { name: "methods", dir: "back" }));
    setTitleFocusSeq((n) => n + 1);
  }, []);

  /** Start paying with a provider: the server creates the attempt and returns the provider's page. */
  const startAttempt = useCallback(async (providerCode, payerAccount) => {
    const { redirect_url } = await checkoutApi.startAttempt(token, providerCode, payerAccount);
    window.location.assign(redirect_url);
  }, [token]);

  /** Group payment: split the order between friends (each pays a share with mobile banking). */
  const createGroup = useCallback(async (organizerName, friends) => {
    applySession(await checkoutApi.createGroup(token, organizerName, friends));
  }, [token, applySession]);
  const cancelGroup = useCallback(async () => {
    applySession(await checkoutApi.cancelGroup(token));
  }, [token, applySession]);

  // A group in progress always shows its tracker (e.g. after a reload or a share payment).
  const groupOpen = !!session?.group && isOpen;
  useEffect(() => {
    if (groupOpen && method !== "group") openDetails("group", { scroll: false });
  }, [groupOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  const returnToMerchant = useCallback((url) => {
    const target = url ?? live.current.session?.redirect_url;
    if (target) window.location.assign(target);
  }, [live]);

  const cancelPayment = useCallback(async () => {
    setBusy(true);
    try {
      const s = await checkoutApi.cancel(token);
      applySession(s);
      toast("Payment cancelled. Returning you to the merchant…");
      setTimeout(() => returnToMerchant(s.redirect_url), 1400);
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy(false);
    }
  }, [token, applySession, toast, returnToMerchant]);

  const value = useMemo(() => ({
    toast, payRef, token, phase, error, session, payment, merchant: session?.merchant ?? null, methods: session?.methods ?? [],
    isOpen, method, marked, view, step, showSeq, titleFocusSeq, success, celebrate, setCelebrate, busy,
    methodInfo, openDetails, chooseMethod, backToMethods, startAttempt, cancelPayment, returnToMerchant, reload: load,
    group: session?.group ?? null, createGroup, cancelGroup,
  }), [toast, token, phase, error, session, payment, isOpen, method, marked, view, step, showSeq, titleFocusSeq, success,
    celebrate, busy, methodInfo, openDetails, chooseMethod, backToMethods, startAttempt, cancelPayment, returnToMerchant, load,
    createGroup, cancelGroup]);

  return <CheckoutContext.Provider value={value}>{children}</CheckoutContext.Provider>;
}

export const useCheckout = () => useContext(CheckoutContext);
