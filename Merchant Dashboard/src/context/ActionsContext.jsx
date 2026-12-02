import { createContext, useCallback, useContext, useMemo } from "react";
import api from "../services/api.js";
import { useModal } from "./ModalContext.jsx";
import { useToast } from "./ToastContext.jsx";
import { usePopoverManager } from "./PopoverContext.jsx";
import WithdrawModal from "../components/modals/WithdrawModal.jsx";
import CreateLinkModal from "../components/modals/CreateLinkModal.jsx";
import TransactionDetailsModal from "../components/modals/TransactionDetailsModal.jsx";
import RefundModal from "../components/modals/RefundModal.jsx";
import { AUTH_STORAGE_KEY, supabase } from "../services/supabase.js";
import { resetLiveContext } from "../services/live.js";
import { USE_MOCK } from "../services/api.js";

/** App-wide actions reachable from several pages (the old `data-action` buttons and row menu). */
const ActionsContext = createContext(null);

export function ActionsProvider({ children }) {
  const { openModal } = useModal();
  const { toast } = useToast();
  const { close: closePop } = usePopoverManager();

  const openWithdraw = useCallback(async () => {
    closePop();
    const [{ accounts, rules }, bal] = await Promise.all([api.listPayoutAccounts(), api.getBalance()]);
    openModal("Withdraw funds", <WithdrawModal accounts={accounts} rules={rules} max={bal.available_minor} />);
  }, [openModal, closePop]);

  const openCreateLink = useCallback(() => {
    closePop();
    openModal("Create payment link", <CreateLinkModal />);
  }, [openModal, closePop]);

  const openRefund = useCallback(async (id) => {
    const t = await api.getTransaction(id);
    const remainingMinor = t.amount_minor - (t.refunded_minor || 0);
    if (!["success", "partially_refunded"].includes(t.status) || remainingMinor <= 0) {
      toast("This transaction has no refundable amount.", "error");
      return;
    }
    openModal(`Refund #${t.public_id}`, <RefundModal t={t} remainingMinor={remainingMinor} />);
  }, [openModal, toast]);

  const showTransaction = useCallback(async (id) => {
    const t = await api.getTransaction(id);
    openModal(`Transaction #${t.public_id}`, <TransactionDetailsModal t={t} />);
  }, [openModal]);

  const logout = useCallback(async () => {
    closePop();
    if (USE_MOCK) { toast("You've been logged out (demo)."); return; }
    toast("Signing out…");
    // Local sign-out needs no network call; cap it so a stuck auth lock can't block logout.
    try {
      await Promise.race([supabase.auth.signOut({ scope: "local" }), new Promise((r) => setTimeout(r, 3000))]);
    } catch (err) {
      console.error(err);
    }
    // Make sure the stored session is gone, then reload into the sign-in screen.
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(AUTH_STORAGE_KEY)).forEach((k) => localStorage.removeItem(k));
    } catch { /* storage unavailable */ }
    resetLiveContext();
    window.location.replace(window.location.pathname);
  }, [closePop, toast]);

  const value = useMemo(() => ({ openWithdraw, openCreateLink, openRefund, showTransaction, logout }),
    [openWithdraw, openCreateLink, openRefund, showTransaction, logout]);
  return <ActionsContext.Provider value={value}>{children}</ActionsContext.Provider>;
}

export const useActions = () => useContext(ActionsContext);
