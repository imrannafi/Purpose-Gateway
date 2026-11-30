import { useCallback, useRef, useState } from "react";
import api from "../services/api.js";
import { useNav, useViewLoader } from "../hooks/index.js";
import { useAppData } from "../context/AppDataContext.jsx";
import { useModal } from "../context/ModalContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import Icon from "../components/ui/Icon.jsx";
import StatusBadge from "../components/ui/StatusBadge.jsx";
import TwoFactorModal from "../components/modals/TwoFactorModal.jsx";

const EMAIL_PREFS = [
  ["payment_failed", "Failed payment alerts", "Email me when a customer payment fails."],
  ["payout", "Payout updates", "Get notified when a payout is requested or settled."],
  ["weekly_report", "Weekly summary", "Receive a weekly email with payment activity."],
  ["payment_success", "Successful payment alerts", "Email me when a customer payment is completed."],
  ["refund", "Refund updates", "Receive updates when a refund is submitted or changes status."],
  ["security", "Security alerts", "Email me about sign-ins and important account changes."],
];
const SMS_PREFS = [
  ["payout", "Payout SMS alerts", "Send payout status updates to the business phone."],
  ["payment", "Payment SMS alerts", "Send important payment updates to the business phone."],
];
const TEAM_ROLE_LABEL = { owner: "Owner", admin: "Admin", finance: "Finance", developer: "Developer", support: "Support", viewer: "Viewer" };

/** Normalise preferences into the form's field order (so snapshots compare reliably). */
const normalizePrefs = (p) => ({
  payout_schedule: p.payout_schedule,
  notify_email: Object.fromEntries(EMAIL_PREFS.map(([name]) => [name, Boolean(p.notify_email[name])])),
  notify_sms: Object.fromEntries(SMS_PREFS.map(([name]) => [name, Boolean(p.notify_sms[name])])),
});

function PreferenceRow({ title, hint, checked, onChange }) {
  return (
    <label className="preference-row">
      <span><strong>{title}</strong><small>{hint}</small></span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function CardHead({ title, hint, children }) {
  return (
    <div className="card__head"><div><h2 className="card__title">{title}</h2><p className="muted section-hint">{hint}</p></div>{children}</div>
  );
}

export default function SettingsView({ active }) {
  const { ready } = useAppData();
  const { openModal } = useModal();
  const { toast } = useToast();
  const nav = useNav();

  const [prefs, setPrefs] = useState(null);
  const [prefsSnapshot, setPrefsSnapshot] = useState(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [company, setCompany] = useState(null);
  const [accounts, setAccounts] = useState(null);
  const [team, setTeam] = useState(null);
  const [twoFactor, setTwoFactor] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("admin");
  const [inviting, setInviting] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [passwords, setPasswords] = useState({ current: "", next: "", confirm: "" });
  const [changingPassword, setChangingPassword] = useState(false);
  const newPasswordRef = useRef(null);
  const confirmRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [preferences, session, accountData, members, security] = await Promise.all([
        api.getMerchantSettings(), api.getSession(), api.listPayoutAccounts(), api.listTeamMembers(), api.getTwoFactorStatus(),
      ]);
      const normalized = normalizePrefs(preferences);
      setPrefs(normalized);
      setPrefsSnapshot(normalized);
      setCompany(session.merchant);
      setAccounts(accountData.accounts);
      setTeam(members);
      setTwoFactor(Boolean(security.two_factor_enabled));
    } catch (err) {
      console.error(err);
      toast("Couldn't load settings.", "error");
    }
  }, [toast]);

  useViewLoader(active, load, ready);

  /* ---------- payout & notification preferences */
  const form = prefs || normalizePrefs({ payout_schedule: "manual", notify_email: {}, notify_sms: {} });
  const prefsChanged = prefsSnapshot && JSON.stringify(prefs) !== JSON.stringify(prefsSnapshot);
  const setPref = (group, name, value) => setPrefs((p) => { const base = p || form; return { ...base, [group]: { ...base[group], [name]: value } }; });

  const savePrefs = async (e) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setSavingPrefs(true);
    try {
      setPrefsSnapshot(normalizePrefs(await api.updateMerchantSettings(prefs)));
      toast("Payout and notification preferences saved");
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't save your preferences.", "error");
    } finally {
      setSavingPrefs(false);
    }
  };

  const resetPrefs = (e) => {
    e.preventDefault();
    if (prefsSnapshot) setPrefs(prefsSnapshot);
  };

  /* ---------- team */
  const invite = async (event) => {
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    setInviting(true);
    try {
      await api.inviteTeamMember({ email: inviteEmail, role: inviteRole });
      setInviteEmail("");
      setTeam(await api.listTeamMembers());
      toast("Team invitation sent");
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't invite team member.", "error");
    } finally { setInviting(false); }
  };

  const removeMember = async (id) => {
    setRemoving(id);
    try {
      await api.removeTeamMember(id);
      setTeam(await api.listTeamMembers());
      toast("Team member removed");
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't remove team member.", "error");
    } finally { setRemoving(null); }
  };

  /* ---------- security */
  const setPassword = (key, value) => {
    setPasswords((p) => ({ ...p, [key]: value }));
    // Clear a previous mismatch / reuse message once the user edits the field.
    if (key === "next") newPasswordRef.current.setCustomValidity("");
    if (key === "confirm") confirmRef.current.setCustomValidity("");
  };

  const changePassword = async (event) => {
    event.preventDefault();
    const formEl = event.currentTarget;
    if (!formEl.reportValidity()) return;
    if (passwords.next !== passwords.confirm) {
      confirmRef.current.setCustomValidity("Passwords do not match.");
      confirmRef.current.reportValidity();
      return;
    }
    confirmRef.current.setCustomValidity("");
    if (passwords.current === passwords.next) {
      newPasswordRef.current.setCustomValidity("Choose a password different from your current password.");
      newPasswordRef.current.reportValidity();
      return;
    }
    newPasswordRef.current.setCustomValidity("");
    setChangingPassword(true);
    try {
      await api.changePassword({ current_password: passwords.current, new_password: passwords.next });
      setPasswords({ current: "", next: "", confirm: "" });
      toast("Password changed");
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't change password.", "error");
    } finally { setChangingPassword(false); }
  };

  const openTwoFactor = async () => {
    const enabled = twoFactor;
    try {
      const setup = enabled ? null : await api.startTwoFactorSetup();
      openModal(enabled ? "Turn off two-factor authentication" : "Set up two-factor authentication",
        <TwoFactorModal enabled={enabled} setup={setup} onChanged={(result) => setTwoFactor(Boolean(result.two_factor_enabled))} />);
    } catch (err) {
      console.error(err);
      toast(err.message || "Couldn't start two-factor setup.", "error");
    }
  };

  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="settings" aria-label="Settings">
      <article className="card section-card">
        <CardHead title="Payout & notifications" hint="Choose your settlement schedule and the updates you receive." />
        <form id="preferencesForm" className="settings-form" onSubmit={savePrefs} onReset={resetPrefs}>
          <div className="field settings-schedule">
            <label htmlFor="payoutSchedule">Payout schedule</label>
            <select id="payoutSchedule" value={form.payout_schedule} onChange={(e) => setPrefs((p) => ({ ...(p || form), payout_schedule: e.target.value }))}>
              <option value="manual">Manual — request payouts when you need them</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
            <span className="field__hint">Automatic settlements require an eligible, verified payout account.</span>
          </div>
          <div className="preference-list">
            {EMAIL_PREFS.map(([name, title, hint]) => (
              <PreferenceRow key={`email-${name}`} title={title} hint={hint} checked={form.notify_email[name]} onChange={(v) => setPref("notify_email", name, v)} />
            ))}
            {SMS_PREFS.map(([name, title, hint]) => (
              <PreferenceRow key={`sms-${name}`} title={title} hint={hint} checked={form.notify_sms[name]} onChange={(v) => setPref("notify_sms", name, v)} />
            ))}
          </div>
          <div className="form-actions"><button className="btn btn--primary" type="submit" disabled={!prefsChanged || savingPrefs}>Save preferences</button><button className="btn btn--ghost" type="reset">Discard</button></div>
        </form>
      </article>

      <article className="card section-card">
        <CardHead title="Company information" hint="Your registered business details and verification status.">
          <a className="btn btn--ghost btn--sm" href="#profile" onClick={(e) => nav("profile", e)}>Edit company info <Icon id="i-arrow-right" /></a>
        </CardHead>
        <div className="settings-readonly" id="settingsCompanyInfo">
          {company && <>
            <span><small>Business name</small><strong>{company.business_name || "—"}</strong></span>
            <span><small>Legal name</small><strong>{company.legal_name || "—"}</strong></span>
            <span><small>Business type</small><strong>{String(company.business_type || "—").replace(/_/g, " ")}</strong></span>
            <span><small>Industry</small><strong>{company.industry || "—"}</strong></span>
            <span><small>Business email</small><strong>{company.email || "—"}</strong></span>
            <span><small>Phone</small><strong>{company.phone || "—"}</strong></span>
            <span><small>Country / currency</small><strong>{company.country_code || "—"} · {company.default_currency || "BDT"}</strong></span>
            <span><small>Verification</small><strong>{String(company.kyc_status || "unknown").replace(/_/g, " ")}</strong></span>
          </>}
        </div>
      </article>

      <article className="card section-card">
        <CardHead title="Bank & payment accounts" hint="Masked account details used for payouts. Full account numbers are not shown here.">
          <a className="btn btn--ghost btn--sm" href="#payouts" onClick={(e) => nav("payouts", e)}>Manage accounts <Icon id="i-arrow-right" /></a>
        </CardHead>
        <div className="account-list" id="settingsAccounts">
          {accounts && (accounts.length ? accounts.map((account) => (
            <div key={account.id} className="account-row"><div>
              <strong>{account.label || account.bank_name || "Payment account"}{account.is_default && <> <StatusBadge tone="success">Default</StatusBadge></>}</strong>
              <small>{account.bank_name || account.account_type || "Payment provider"} · {account.account_name || "Merchant account"} · {account.status || "unknown"}</small>
            </div></div>
          )) : <p className="muted">No payment accounts are connected.</p>)}
        </div>
        <p className="field__hint">Sandbox/demo account information only. Connect or update real accounts through the secure provider onboarding flow.</p>
      </article>

      <article className="card section-card">
        <CardHead title="Team members" hint="Invite teammates and assign least-privilege access roles." />
        <form id="teamInviteForm" className="team-invite-form" onSubmit={invite}>
          <div className="field"><label htmlFor="teamEmail">Email address</label><input id="teamEmail" type="email" required maxLength={254} placeholder="teammate@example.com" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} /></div>
          <div className="field"><label htmlFor="teamRole">Role</label>
            <select id="teamRole" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
              <option value="admin">Admin</option><option value="finance">Finance</option><option value="developer">Developer</option><option value="support">Support</option><option value="viewer">Viewer</option>
            </select>
          </div>
          <button className="btn btn--primary" type="submit" disabled={inviting}>Send invitation</button>
        </form>
        <div className="table-wrap">
          <table className="table" id="teamTable" hidden={team ? team.length === 0 : false}>
            <thead><tr><th>Team member</th><th>Role</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {team && team.map((member) => (
                <tr key={member.id}>
                  <td>{member.full_name || member.email}{member.full_name && <span className="table-sub">{member.email}</span>}</td>
                  <td>{TEAM_ROLE_LABEL[member.role] || member.role}</td>
                  <td><StatusBadge tone={member.status === "active" ? "success" : "pending"}>{member.status === "invited" ? "Invitation sent" : member.status}</StatusBadge></td>
                  <td>{member.role === "owner" ? "" : <button className="btn btn--ghost btn--sm" type="button" aria-label={`Remove ${member.email}`} disabled={removing === member.id} onClick={() => removeMember(member.id)}>Remove</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table__empty" id="teamEmpty" hidden={team ? team.length > 0 : true}>No team members yet.</p>
      </article>

      <article className="card section-card">
        <CardHead title="Security" hint="Protect your merchant account and sign-in credentials." />
        <div className="security-two-factor">
          <div><strong>Two-factor authentication</strong><p className="muted">Add a second verification step when signing in.</p><StatusBadge id="twoFactorStatus" tone={twoFactor ? "success" : "pending"}>{twoFactor ? "Enabled" : "Not enabled"}</StatusBadge></div>
          <button className="btn btn--ghost" id="twoFactorAction" type="button" onClick={openTwoFactor}>{twoFactor ? "Turn off 2FA" : "Set up 2FA"}</button>
        </div>
        <form id="passwordForm" className="settings-form security-password" onSubmit={changePassword}>
          <h3>Change password</h3>
          <div className="settings-form__grid">
            <div className="field"><label htmlFor="currentPassword">Current password</label><input id="currentPassword" type="password" autoComplete="current-password" required value={passwords.current} onChange={(e) => setPassword("current", e.target.value)} /></div>
            <div className="field"><label htmlFor="newPassword">New password</label><input id="newPassword" ref={newPasswordRef} type="password" autoComplete="new-password" minLength={12} required value={passwords.next} onChange={(e) => setPassword("next", e.target.value)} /><span className="field__hint">Use at least 12 characters.</span></div>
            <div className="field"><label htmlFor="confirmPassword">Confirm new password</label><input id="confirmPassword" ref={confirmRef} type="password" autoComplete="new-password" minLength={12} required value={passwords.confirm} onChange={(e) => setPassword("confirm", e.target.value)} /></div>
          </div>
          <div className="form-actions"><button className="btn btn--primary" type="submit" disabled={changingPassword}>Change password</button></div>
        </form>
        <p className="field__hint">Password and two-factor changes require secure backend verification in production. Demo mode does not change real credentials.</p>
      </article>

      <article className="card section-card">
        <CardHead title="Payment management" hint="Connect providers, manage availability and set preferred payment options.">
          <a className="btn btn--ghost btn--sm" href="#payment-methods" onClick={(e) => nav("payment-methods", e)}>Open payment management <Icon id="i-arrow-right" /></a>
        </CardHead>
      </article>
    </section>
  );
}
