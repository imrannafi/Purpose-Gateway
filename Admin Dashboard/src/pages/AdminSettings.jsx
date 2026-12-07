import { useEffect, useState } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import { QuickAction } from './dashboard/QuickActions.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData } from '../hooks/usePageData.js';
import { fmtDateTime } from '../lib/format.js';

const SECURITY_LINKS = [
  { icon: 'user', title: 'Two-factor authentication', page: 'admin-users', action: 'Manage account security' },
  { icon: 'monitor', title: 'Sign-in and access history', detail: 'Review recent sign-ins and approved-network settings.', page: 'admin-users', action: 'Review admins' },
  { icon: 'file', title: 'Security audit trail', detail: 'Review administrative and authentication events.', page: 'audit', action: 'Open security center' },
];

/** Rendered once per loaded snapshot; owns the live date-format preview. */
function AdminSettingsView({ data, profile, onSaved }) {
  const { toast, theme, toggleTheme, settings: savedSettings } = useApp();
  const { timeZones, dateFormats, ranges } = data.options;
  const [draft, setDraft] = useState({ timeZone: data.settings.timeZone, dateFormat: data.settings.dateFormat });
  const preview = fmtDateTime(new Date().toISOString(), { ...savedSettings, ...draft });
  const dark = theme === 'dark';

  const onSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const changes = {
      timeZone: form.elements.timeZone.value,
      dateFormat: form.elements.dateFormat.value,
      defaultRange: form.elements.defaultRange.value,
    };
    try {
      const result = await DataService.saveAdminSettings(changes);
      await onSaved(result.settings);
      toast(result.demo ? 'Settings saved in this browser' : 'Settings saved');
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to save settings');
    }
  };

  return (
    <>
      <header className="provider-page-head admin-settings-page-head">
        <div><p className="merchant-eyebrow">PREFERENCES &amp; SECURITY</p><h1>Settings</h1><p>Personalize your dashboard and review important account controls.</p></div>
        <button type="button" className="merchant-btn" onClick={toggleTheme}><Icon name={dark ? 'moon' : 'sun'} /> Switch to {dark ? 'light' : 'dark'} theme</button>
      </header>
      <form id="adminSettingsForm" onSubmit={onSubmit}>
        <section className="card admin-settings-card">
          <header className="card__head"><div><h2><Icon name="gear" /> Dashboard preferences</h2><p className="card__sub">Choose how dates and reporting periods are displayed across the dashboard.</p></div></header>
          <div className="admin-settings-preference-grid">
            <label>Time zone<select name="timeZone" required defaultValue={data.settings.timeZone} onChange={(event) => setDraft((current) => ({ ...current, timeZone: event.target.value }))}>
              {timeZones.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select><small>Displayed dates use this time zone.</small></label>
            <label>Date format<select name="dateFormat" required defaultValue={data.settings.dateFormat} onChange={(event) => setDraft((current) => ({ ...current, dateFormat: event.target.value }))}>
              {dateFormats.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select><small>Example: <span>{preview}</span></small></label>
            <label>Default dashboard period<select name="defaultRange" required defaultValue={data.settings.defaultRange}>
              {ranges.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select><small>Applied when opening the dashboard.</small></label>
          </div>
          <div className="admin-settings-save-bar"><p>Time zone and default range are saved to your account; date format is saved in this browser.</p><button type="submit" className="merchant-btn merchant-btn--primary">Save settings</button></div>
        </section>
      </form>
      <section className="card admin-settings-card">
        <header className="card__head"><div><h2><Icon name="shield" /> Account security</h2><p className="card__sub">Review security controls managed by your administrator account.</p></div></header>
        <div className="admin-settings-security-grid">
          {SECURITY_LINKS.map((link) => (
            <article key={link.title}>
              <span className="admin-settings-security-icon"><Icon name={link.icon} /></span>
              <div><strong>{link.title}</strong><small>{link.detail || (profile.twoFactorEnabled
                ? <span className="settings-security-status is-secure">Two-factor authentication enabled</span>
                : <span className="settings-security-status is-warning">Two-factor authentication not enabled</span>)}</small></div>
              <a className="merchant-btn merchant-btn--subtle" href={`#${link.page}`}>{link.action}</a>
            </article>
          ))}
        </div>
        <p className="admin-settings-security-note">Password changes, session revocation, sign-in restrictions, and two-factor enrollment must be performed by the authenticated identity backend; they are not simulated here.</p>
      </section>
      <section className="card admin-settings-card admin-settings-shortcuts">
        <header className="card__head"><div><h2><Icon name="pulse" /> Account &amp; operations</h2><p className="card__sub">Open the dedicated modules for controls that affect your profile or payment operations.</p></div></header>
        <div>
          <QuickAction page="profile" color="violet" icon="user" label="Update admin profile" />
          <QuickAction page="alerts" color="blue" icon="bell" label="Notification preferences" />
          <QuickAction page="monitor" color="amber" icon="pulse" label="System health monitoring" />
        </div>
      </section>
      <p className="admin-settings-footnote">{data.demo ? 'Dashboard preferences persist in this browser only. They are not shared across devices.' : 'Dashboard preferences are associated with your admin account.'}</p>
    </>
  );
}

export default function AdminSettings() {
  const { reportError, setSettings, setRange } = useApp();
  const [snapshot, load] = usePageData(async () => {
    const [data, profile] = await Promise.all([DataService.getAdminSettings(), DataService.getMyAdminProfile()]);
    setSettings(data.settings);
    return { data, profile };
  });

  useEffect(() => { load().catch(reportError('Failed to load admin settings')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onSaved = async (saved) => {
    setSettings(saved);
    setRange(saved.defaultRange);
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
    await load();
  };

  if (!snapshot) return <Skeleton />;
  return <AdminSettingsView data={snapshot.data} profile={snapshot.profile} onSaved={onSaved} />;
}
