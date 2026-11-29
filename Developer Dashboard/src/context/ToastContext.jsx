import { createContext, useCallback, useContext, useRef, useState } from "react";
import Icon from "../components/common/Icon";

const ToastContext = createContext(() => {});

export function useToast() {
  return useContext(ToastContext);
}

function Toast({ toast, onDone }) {
  const error = toast.type === "error";
  return (
    <div
      className={"toast" + (error ? " toast--error" : "") + (toast.leaving ? " is-leaving" : "")}
      onAnimationEnd={() => { if (toast.leaving) onDone(toast.id); }}
    >
      <Icon id={error ? "i-alert" : "i-check"} className="icon--sm" />
      <span>{toast.msg}</span>
    </div>
  );
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const toast = useCallback((msg, type) => {
    const id = nextId.current++;
    setToasts((list) => list.concat({ id, msg, type, leaving: false }));
    setTimeout(() => {
      setToasts((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    }, 2800);
  }, []);

  const remove = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toasts" id="toasts" aria-live="polite" aria-atomic="false">
        {toasts.map((t) => <Toast key={t.id} toast={t} onDone={remove} />)}
      </div>
    </ToastContext.Provider>
  );
}
