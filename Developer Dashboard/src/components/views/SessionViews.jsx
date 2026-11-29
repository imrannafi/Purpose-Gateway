import ActionButton from "../common/ActionButton";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { useToast } from "../../context/ToastContext";

const NOTE_STYLE = { fontSize: "13.5px", marginBottom: "18px" };

export function LogoutView() {
  const { closeView, openView, unlockView } = usePortal();
  const signOut = () => api.signOut().then(() => { unlockView(); openView("signedout"); });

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

export function SignedOutView() {
  const { closeView, unlockView, firstName } = usePortal();
  const toast = useToast();
  const signIn = () => api.signIn().then(() => {
    unlockView();
    closeView();
    toast("Welcome back, " + firstName);
  });

  return (
    <div className="v-section">
      <p className="v-muted" style={NOTE_STYLE}>You have been signed out of Purpose Gateway.</p>
      <div className="v-form__foot">
        <ActionButton variant="btn btn--blue btn--sm" label="Sign back in" busyLabel="Signing in…" data-action="sign-in" autoFocus onClick={signIn} />
      </div>
    </div>
  );
}
