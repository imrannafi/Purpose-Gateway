import { useState } from "react";
import api from "../../services/api.js";
import { useModal } from "../../context/ModalContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";

/** Enable (with setup info) or disable two-factor authentication. */
export default function TwoFactorModal({ enabled, setup, onChanged }) {
  const { closeModal } = useModal();
  const { toast } = useToast();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const result = enabled ? await api.disableTwoFactor(code) : await api.confirmTwoFactor(code);
      onChanged(result);
      closeModal();
      toast(enabled ? "Two-factor authentication disabled" : "Two-factor authentication enabled");
    } catch (err) {
      console.error(err);
      setError(err.message || "Couldn't update two-factor authentication.");
      setSubmitting(false);
    }
  };

  return (
    <>
      <p className="muted">{enabled ? "Enter the 6-digit code from your authenticator app to disable 2FA." : "Add this setup key to your authenticator app, then verify the 6-digit code."}</p>
      {setup && <>
        <div className="security-setup-key"><small>Authenticator setup URI</small><code>{setup.setup_uri}</code></div>
        {setup.demo_only && <p className="field__hint">Sandbox demo code: <strong>{setup.demo_code}</strong>. This is not a real authenticator credential.</p>}
      </>}
      <form id="twoFactorForm" className="section-card" onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="twoFactorCode">Verification code</label>
          <input id="twoFactorCode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" minLength={6} maxLength={6} required placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />
          <span className="field__error" id="twoFactorError" role="alert">{error}</span>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn--ghost" data-close>Cancel</button>
          <button type="submit" className="btn btn--primary" disabled={submitting}>{enabled ? "Disable 2FA" : "Verify and enable"}</button>
        </div>
      </form>
    </>
  );
}
