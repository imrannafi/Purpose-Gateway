import { useEffect, useState } from 'react';
import Icon from '../components/common/Icon.jsx';
import Skeleton from '../components/common/Skeleton.jsx';
import SummaryCard from '../components/common/SummaryCard.jsx';
import EmptyRow from '../components/common/EmptyRow.jsx';
import Dialog from '../components/common/Dialog.jsx';
import DataService from '../services/dataService.js';
import { useApp } from '../context/AppContext.jsx';
import { usePageData } from '../hooks/usePageData.js';
import { sessionState } from '../state/sessionState.js';
import { fmtDateTime, nfIN, timeAgo } from '../lib/format.js';
import { adminUserStatusLabel, validIPv4Range } from '../lib/labels.js';

const rolePermissionsFor = (options, role) => options.rolePermissions?.[role] || [];
const defaultRole = (options) => options.roles.find((role) => /support/i.test(role)) || options.roles[options.roles.length - 1] || '';

function AdminUserDialog({ admin, options, isCreating, onClose, onSubmit }) {
  const [permissions, setPermissions] = useState(() => new Set(admin ? admin.permissions : rolePermissionsFor(options, defaultRole(options))));
  const togglePermission = (key) => setPermissions((current) => {
    const next = new Set(current);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  return (
    <Dialog
      className="admin-user-dialog"
      backdropClassName="admin-users-backdrop"
      labelledBy="adminUserDialogTitle"
      onClose={onClose}
      onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}
    >
      <header className="merchant-profile-head"><div className="merchant-profile-identity"><span className="merchant-avatar merchant-avatar--large">{admin?.name?.slice(0, 1) || '＋'}</span><div><h2 id="adminUserDialogTitle">{isCreating ? 'Create admin account' : `Manage ${admin.name}`}</h2><p className="merchant-profile-meta">{isCreating ? 'Invite an administrator and configure access.' : `${admin.email} · ${admin.id}`}</p></div></div><button type="button" className="merchant-icon-action" aria-label="Close dialog" onClick={onClose}><Icon name="x" /></button></header>
      <div className="merchant-profile-content admin-user-dialog-content">
        <form id="adminUserForm" onSubmit={(event) => onSubmit(event, options.permissions.map((permission) => permission.key).filter((key) => permissions.has(key)))}>
          <section className="admin-settings-section"><h3>Admin profile</h3><div className="admin-form-grid">
            <label>Full name<input name="name" required maxLength={100} autoComplete="name" defaultValue={admin?.name || ''} placeholder="Enter full name" /></label>
            <label>Work email<input type="email" name="email" required maxLength={254} autoComplete="email" defaultValue={admin?.email || ''} placeholder="admin@example.com" /></label>
            <label>Role<select name="role" id="adminRoleSelect" required defaultValue={admin?.role || defaultRole(options)} onChange={(event) => setPermissions(new Set(rolePermissionsFor(options, event.target.value)))}>
              {options.roles.map((role) => <option key={role} value={role}>{role}</option>)}
            </select></label>
            {isCreating && <p className="admin-invite-note">The person must already have a Purpose Gateway sign-in with this email. No password is collected here.</p>}
          </div></section>
          <section className="admin-settings-section"><div className="admin-section-heading"><div><h3>Permissions</h3><p>Permissions are granted by the selected role (roles and role_permissions tables).</p></div></div><div className="admin-permissions-grid">
            {options.permissions.map((permission) => (
              <label key={permission.key} className="admin-permission-option"><input type="checkbox" name="permission" value={permission.key} checked={permissions.has(permission.key)} disabled onChange={() => togglePermission(permission.key)} /><span>{permission.label}</span></label>
            ))}
          </div></section>
          <section className="admin-settings-section"><div className="admin-section-heading"><div><h3>Access restrictions</h3><p>Limit sign-in to approved IPv4 addresses or CIDR ranges.</p></div></div>
            <label className="admin-check-option"><input type="checkbox" name="requireApprovedNetwork" defaultChecked={Boolean(admin?.requireApprovedNetwork)} /><span>Require sign-in from an approved network</span></label>
            <label className="admin-form-label">Allowed IPv4 addresses / CIDR ranges<textarea name="allowedIpRanges" rows={3} placeholder="One per line, e.g. 203.0.113.0/24" defaultValue={(admin?.allowedIpRanges || []).join('\n')} /></label>
          </section>
          <section className="admin-settings-section admin-security-section"><div className="admin-section-heading"><div><h3>Account security</h3><p>Two-factor enrollment must be enforced and verified by the identity backend.</p></div></div>
            <label className="admin-check-option"><input type="checkbox" name={isCreating ? 'twoFactorRequired' : 'twoFactorEnabled'} defaultChecked={Boolean(admin?.twoFactorEnabled || isCreating)} /><span>{isCreating ? 'Require two-factor enrollment before access' : 'Two-factor authentication enrolled'}</span></label>
            <p className="admin-safety-note">{isCreating ? 'The person must already have a Purpose Gateway sign-in. The account stays inactive (invitation pending) until a Super Admin activates it.' : 'This records the enrollment flag for this admin. Authenticator enrollment itself happens in the admin’s own Supabase Auth account (TOTP).'}</p>
          </section>
          <div className="admin-form-actions"><button type="button" className="merchant-btn" onClick={onClose}>Cancel</button><button type="submit" className="merchant-btn merchant-btn--primary">{isCreating ? 'Create admin & invite' : 'Save admin settings'}</button></div>
        </form>
        {admin && (
          <section className="admin-settings-section admin-login-history"><div className="admin-section-heading"><div><h3>Recent login history</h3><p>IP addresses are masked in this view.</p></div><span className="merchant-count">{admin.loginHistory.length} events</span></div><div className="merchant-table-wrap"><table className="merchant-table"><thead><tr><th>Time</th><th>Location</th><th>IP address</th><th>Device</th><th>Result</th><th>2FA</th></tr></thead><tbody>
            {admin.loginHistory?.length
              ? admin.loginHistory.map((entry, index) => (
                <tr key={index}><td>{timeAgo(entry.at)}<small>{fmtDateTime(entry.at)}</small></td><td>{entry.location}</td><td>{String(entry.ipAddress || '—').replace(/(\.\d{1,3})$/, '.**')}</td><td>{entry.device}</td><td><span className={`admin-login-result ${entry.outcome.startsWith('Success') ? 'is-success' : 'is-failed'}`}>{entry.outcome}</span></td><td>{entry.twoFactor ? 'Verified' : 'Not used'}</td></tr>
              ))
              : <EmptyRow colSpan={6}>No login events are available.</EmptyRow>}
          </tbody></table></div></section>
        )}
      </div>
    </Dialog>
  );
}

export default function AdminUserManagement() {
  const { toast, reportError, adminProfile } = useApp();
  const [data, load] = usePageData(async () => {
    const filters = { ...sessionState.adminUserFilters };
    const dialogId = sessionState.adminUserDialogId;
    const [allAdmins, users, options] = await Promise.all([
      DataService.getAdminUsers(),
      DataService.getAdminUsers(filters),
      DataService.getAdminAccessOptions(),
    ]);
    const selectedAdmin = dialogId && dialogId !== 'new' ? await DataService.getAdminUser(dialogId) : null;
    return { allAdmins, users, options, selectedAdmin, dialogId, filters };
  });

  useEffect(() => { load().catch(reportError('Failed to load admin accounts')); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const openDialog = async (dialogId) => {
    try {
      sessionState.adminUserDialogId = dialogId;
      await load();
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to complete admin account action');
    }
  };
  const closeDialog = () => openDialog(null);

  const toggleStatus = async (id) => {
    try {
      const admin = await DataService.getAdminUser(id);
      const nextStatus = admin.status === 'active' ? 'inactive' : 'active';
      if (admin.id === adminProfile?.id && nextStatus === 'inactive') {
        toast('You cannot deactivate your own account');
        return;
      }
      if (nextStatus === 'inactive' && !window.confirm(`Deactivate ${admin.name}'s admin account? Their sessions should be revoked.`)) return;
      await DataService.updateAdminUser(id, { status: nextStatus });
      toast(`Admin account ${nextStatus === 'active' ? 'activated' : 'deactivated'}`);
      await load();
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to complete admin account action');
    }
  };

  const onFilter = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    sessionState.adminUserFilters = { q: String(form.get('q') || '').trim(), status: String(form.get('status') || 'all') };
    load().catch(reportError('Unable to filter admin accounts'));
  };

  const onSave = async (event, permissions) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const isCreating = data.dialogId === 'new';
    const allowedIpRanges = String(values.get('allowedIpRanges') || '').split(/\r?\n/).map((range) => range.trim()).filter(Boolean);
    if (allowedIpRanges.some((range) => !validIPv4Range(range))) {
      toast('Enter valid IPv4 addresses or CIDR ranges, one per line');
      return;
    }
    if (values.has('requireApprovedNetwork') && allowedIpRanges.length === 0) {
      toast('Add at least one approved network before requiring network restrictions');
      return;
    }
    const adminInput = {
      name: String(values.get('name') || '').trim(),
      email: String(values.get('email') || '').trim(),
      role: String(values.get('role') || ''),
      permissions,
      requireApprovedNetwork: values.has('requireApprovedNetwork'),
      allowedIpRanges,
      twoFactorEnabled: values.has('twoFactorEnabled'),
    };
    if (isCreating) adminInput.twoFactorRequired = values.has('twoFactorRequired');
    try {
      if (isCreating) {
        await DataService.createAdminUser(adminInput);
        toast('Admin account added as invitation pending; activate it when ready');
      } else {
        await DataService.updateAdminUser(data.selectedAdmin.id, adminInput);
        toast('Admin profile and access settings saved');
      }
      sessionState.adminUserDialogId = null;
      await load();
    } catch (error) {
      console.error(error);
      toast(error.message || 'Unable to save admin account');
    }
  };

  if (!data) return <Skeleton />;
  const { allAdmins, users, options, selectedAdmin, dialogId, filters } = data;
  const activeCount = allAdmins.filter((admin) => admin.status === 'active').length;
  const protectedCount = allAdmins.filter((admin) => admin.twoFactorEnabled).length;
  const adminsNeeding2FA = allAdmins.filter((admin) => admin.status === 'active' && !admin.twoFactorEnabled).length;

  return (
    <>
      <header className="merchant-page-head admin-users-page-head">
        <div><p className="merchant-eyebrow">SECURITY &amp; ACCESS CONTROL</p><h1>Admin User &amp; Role Management</h1><p>Create administrator accounts, assign least-privilege access, and review authentication activity.</p></div>
        <div className="admin-users-header-actions"><span className="merchant-demo-note"><Icon name="alert" /> Live data · changes are saved and audited</span><button type="button" className="merchant-btn merchant-btn--primary" onClick={() => openDialog('new')}><Icon name="plus" /> Add admin</button></div>
      </header>
      <div className="merchant-summary admin-user-summary">
        <SummaryCard icon="users" color="blue" label="Admin accounts" value={nfIN.format(allAdmins.length)} />
        <SummaryCard icon="check" color="green" label="Active" value={nfIN.format(activeCount)} />
        <SummaryCard icon="shield" color="violet" label="2FA protected" value={`${nfIN.format(protectedCount)} / ${nfIN.format(allAdmins.length)}`} />
        <SummaryCard icon="alert" color="amber" label="Active accounts without 2FA" value={nfIN.format(adminsNeeding2FA)} />
      </div>
      <section className="card merchant-panel admin-users-panel">
        <header className="card__head"><div><h2><Icon name="users" /> Administrator accounts</h2><p className="card__sub">Review roles, account status, security posture, and recent sign-ins.</p></div></header>
        <form className="merchant-toolbar admin-users-toolbar" id="adminUserFilters" onSubmit={onFilter}>
          <label className="merchant-search"><Icon name="search" /><input type="search" name="q" placeholder="Search name, email, role or ID" defaultValue={filters.q} /></label>
          <label className="merchant-filter"><span>Status</span><select name="status" defaultValue={filters.status}>
            {['all', 'active', 'inactive'].map((status) => <option key={status} value={status}>{status === 'all' ? 'All statuses' : status === 'active' ? 'Active' : 'Inactive / invitation pending'}</option>)}
          </select></label>
          <button type="submit" className="merchant-btn"><Icon name="search" /> Search</button>
        </form>
        <div className="merchant-table-wrap"><table className="merchant-table admin-user-table"><thead><tr><th>Administrator</th><th>Role</th><th>Permissions</th><th>Two-factor</th><th>Last login</th><th>Status</th><th>Actions</th></tr></thead><tbody>
          {users.length
            ? users.map((admin) => {
              const isSelf = admin.id === adminProfile?.id;
              const pending = admin.invitationStatus === 'pending';
              return (
                <tr key={admin.id}>
                  <td data-label="Admin"><div className="merchant-identity"><span className="merchant-avatar">{admin.name.slice(0, 1)}</span><span><strong>{admin.name}{isSelf && <> <small className="admin-current-label">You</small></>}</strong><small>{admin.email} · {admin.id}</small></span></div></td>
                  <td data-label="Role"><span className="admin-role-badge">{admin.role}</span></td>
                  <td data-label="Permissions">{nfIN.format(admin.permissions.length)} permissions</td>
                  <td data-label="Two-factor"><span className={`admin-security-badge ${admin.twoFactorEnabled ? 'is-enabled' : 'is-disabled'}`}>{admin.twoFactorEnabled ? 'Enabled' : 'Not enabled'}</span></td>
                  <td data-label="Last login">{admin.loginHistory?.length ? timeAgo(admin.loginHistory[0].at) : 'Never'}</td>
                  <td data-label="Status"><span className={`merchant-status merchant-status--${pending ? 'pending' : admin.status === 'active' ? 'active' : 'suspended'}`}>{adminUserStatusLabel(admin)}</span></td>
                  <td data-label="Actions"><div className="merchant-row-actions">
                    <button type="button" className="merchant-btn merchant-btn--subtle" onClick={() => openDialog(admin.id)}>Manage</button>
                    <button
                      type="button"
                      className={`merchant-btn ${admin.status === 'active' ? 'merchant-btn--reject' : 'merchant-btn--approve'}`}
                      disabled={isSelf || pending}
                      title={isSelf ? 'You cannot deactivate your own account' : pending ? 'The admin must accept their invitation before activation' : undefined}
                      onClick={() => toggleStatus(admin.id)}
                    >
                      {pending ? 'Invite pending' : admin.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </div></td>
                </tr>
              );
            })
            : <EmptyRow colSpan={7}>No admin accounts match your filters.</EmptyRow>}
        </tbody></table></div>
        <p className="merchant-record-note">Showing {users.length} of {allAdmins.length} admin accounts. Every change is written to the audit log.</p>
      </section>
      <p className="admin-users-safety-note">Database access is enforced by row-level security: only active admin accounts can read or change platform data. Roles come from the roles table; network restrictions are recorded as policy for this admin.</p>
      {dialogId && <AdminUserDialog admin={selectedAdmin} options={options} isCreating={dialogId === 'new'} onClose={closeDialog} onSubmit={onSave} />}
    </>
  );
}
