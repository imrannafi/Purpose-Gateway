import ActionButton from "../common/ActionButton";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";

const NOTE_STYLE = { fontSize: "13.5px", marginBottom: "18px" };

/* Signing out ends the Supabase session; the auth gate then shows the sign-in form. */
export function LogoutView() {
  const { closeView } = usePortal();
  const toast = useToast();
  const signOut = () => api.signOut().catch((err) => toast(err.message || "Couldn't sign out", "error"));

  return (
    <div className="v-section">
      <p className="v-muted" style={NOTE_STYLE}>You&apos;ll be signed out of the developer portal on this device. Your keys, webhooks and settings are kept.</p>
      <div className="v-form__foot">
        <button type="button" className="btn btn--sm btn--ghost" data-action="close-view" onClick={closeView}>Cancel</button>
        <ActionButton icon="i-logout" label="Sign out" className="btn--danger" busyLabel="Signing out…" data-action="sign-out" onClick={signOut} />
      </div>
    </div>
  );
}
