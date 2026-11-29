/* Checkout state + controller: order, user, wallet, providers, current
   method/view/step, group lock, and the actions that move between steps.
   Replaces the original window.PG state and event bus. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import api from "../api/api.js";
import { METHOD_CODE, STEP_NAMES } from "../lib/constants.js";
import { reducedMotion } from "../lib/motion.js";
import { useLatest } from "../hooks/useLatest.js";
import { useToast } from "./ToastContext.jsx";

const CheckoutContext = createContext(null);
const NO_SHOWS = { card: 0, mobile: 0, wallet: 0, group: 0 };

export function CheckoutProvider({ children }) {
  const toast = useToast();
  const sessionRef = useRef(null);
  const payRef = useRef(null);

  const [loaded, setLoaded] = useState(false);
  const [order, setOrder] = useState(null);
  const [user, setUser] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [providers, setProviders] = useState([]);

  const [method, setMethod] = useState(null);       // method whose panel is shown
  const [marked, setMarked] = useState(null);       // highlighted tile in step 1
  const [view, setView] = useState({ name: "methods", dir: "forward" });
  const [step, setStep] = useState(1);
  const [groupLocked, setGroupLocked] = useState(false);
  const [showSeq, setShowSeq] = useState(NO_SHOWS); // bumps each time a panel is opened
  const [resetKey, setResetKey] = useState(0);      // remounts panels on restart
  const [titleFocusSeq, setTitleFocusSeq] = useState(0);
  const [success, setSuccess] = useState(null);     // { payment, method, detail, seq }
  const [celebrate, setCelebrate] = useState(false);
  const [resumePaymentId, setResumePaymentId] = useState(null);

  const live = useLatest({ groupLocked });

  // Keep the session's current_step in sync with the stepper.
  useEffect(() => {
    const s = sessionRef.current;
    const stepName = STEP_NAMES[step];
    if (s && s.current_step !== stepName) {
      s.current_step = stepName;
      api.updateSession(s.id, { current_step: stepName });
    }
  }, [step, loaded]);

  const provider = useCallback((code) => providers.find((p) => p.code === code) || null, [providers]);

  const openDetails = useCallback((m, { scroll = true } = {}) => {
    if (live.current.groupLocked && m !== "group") { toast("Cancel the group requests first to use another method."); m = "group"; }
    setMethod(m);
    setMarked(m);
    api.updateSession(sessionRef.current.id, { selected_method_code: METHOD_CODE[m] });
    setShowSeq((s) => ({ ...s, [m]: s[m] + 1 }));
    setView((v) => (v.name === "details" ? v : { name: "details", dir: "forward" }));
    setStep(2);
    if (scroll && window.innerWidth <= 1100) payRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  }, [live, toast]);

  const chooseMethod = useCallback((m) => {
    if (!METHOD_CODE[m]) return;
    setMarked(m);
    // Brief pause so the selection animation registers before moving on.
    setTimeout(() => openDetails(m), reducedMotion() ? 0 : 380);
  }, [openDetails]);

  const backToMethods = useCallback(() => {
    if (live.current.groupLocked) { toast("Cancel the group requests first to change method."); return; }
    setView((v) => (v.name === "methods" ? v : { name: "methods", dir: "back" }));
    setStep(1);
    setTitleFocusSeq((n) => n + 1);
  }, [live, toast]);

  const restart = useCallback(() => {
    setResetKey((k) => k + 1);
    setShowSeq(NO_SHOWS);
    // The last panel stays selected inside the (now hidden) details view, as in the original.
    setMarked(null);
    setGroupLocked(false);
    setView((v) => (v.name === "methods" ? v : { name: "methods", dir: "back" }));
    setStep(1);
    api.getWallet().then(setWallet).catch(() => {});
  }, []);

  const onPaid = useCallback((payload) => {
    setSuccess({ ...payload, seq: Date.now() });
    setStep(3);
  }, []);

  // Init: load the checkout session, then resume where the customer was.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const params = new URLSearchParams(location.search);
      const data = await api.getCheckout(params.get("session") || "cs_7Hk2pQ9xLm");
      sessionRef.current = data.session;
      setOrder(data.order);
      setUser(data.user);
      setWallet(data.wallet || null);
      setProviders((data.payment_providers || [])
        .filter((p) => p.method_code === "mobile_banking" && p.is_active !== false)
        .sort((a, b) => a.sort_order - b.sort_order));
      setLoaded(true);

      // Returning from a provider's hosted page (live mode): ?payment_id=…
      const returning = params.get("payment_id");
      if (returning) { setResumePaymentId(returning); openDetails("mobile", { scroll: false }); return; }

      // Resume step 2 if the session says the customer was already there.
      const uiMethod = Object.keys(METHOD_CODE).find((k) => METHOD_CODE[k] === data.session.selected_method_code);
      if (data.session.current_step === "payment_details" && uiMethod) openDetails(uiMethod, { scroll: false });
      else setStep(1);
    })();
  }, [openDetails]);

  const value = useMemo(() => ({
    api, toast, sessionRef, payRef,
    loaded, order, setOrder, user, wallet, setWallet, providers, provider,
    method, marked, view, step, groupLocked, setGroupLocked,
    showSeq, resetKey, titleFocusSeq, success, celebrate, setCelebrate, resumePaymentId,
    openDetails, chooseMethod, backToMethods, restart, onPaid,
  }), [toast, loaded, order, user, wallet, providers, provider, method, marked, view, step, groupLocked,
    showSeq, resetKey, titleFocusSeq, success, celebrate, resumePaymentId, openDetails, chooseMethod, backToMethods, restart, onPaid]);

  return <CheckoutContext.Provider value={value}>{children}</CheckoutContext.Provider>;
}

export const useCheckout = () => useContext(CheckoutContext);
