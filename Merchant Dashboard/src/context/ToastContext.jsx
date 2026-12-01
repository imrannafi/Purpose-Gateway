import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import Icon from "../components/ui/Icon.jsx";

const ToastContext = createContext(null);
const ToastListContext = createContext([]);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const toast = useCallback((msg, type = "ok") => {
    const id = ++nextId.current;
    setToasts((list) => [...list, { id, msg, type, leaving: false }]);
    setTimeout(() => {
      setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
      setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), 220);
    }, 3200);
  }, []);

  const copyText = useCallback(async (text, label = "Copied to clipboard") => {
    try { await navigator.clipboard.writeText(text); toast(label); }
    catch { toast("Couldn't copy. Please copy it manually.", "error"); }
  }, [toast]);

  const value = useMemo(() => ({ toast, copyText }), [toast, copyText]);
  return (
    <ToastContext.Provider value={value}>
      <ToastListContext.Provider value={toasts}>{children}</ToastListContext.Provider>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/** The fixed toast stack (rendered once, at the end of the app). */
export function ToastStack() {
  const toasts = useContext(ToastListContext);
  return (
    <div className="toast-stack" id="toasts" aria-live="polite" aria-atomic="false">
      {toasts.map((t) => (
        <div key={t.id} className={"toast" + (t.type === "error" ? " is-error" : "") + (t.leaving ? " is-leaving" : "")}>
          <Icon id={t.type === "error" ? "i-alert" : "i-check"} />
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}
