import Icon from '../common/Icon.jsx';
import BrandLogo from './BrandLogo.jsx';
import { useMenuTrigger } from './Dropdown.jsx';
import { useAdminIdentity } from './AdminAvatar.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { nfIN } from '../../lib/format.js';

const NAV_ITEMS = [
  { page: 'dashboard', icon: 'home', label: 'Dashboard' },
  { page: 'providers', icon: 'server', label: 'Payment Provider Management' },
  { page: 'routing', icon: 'route', label: 'Smart Routing' },
  { page: 'finance', icon: 'dollar', label: 'Financial Management' },
  { page: 'reconciliation', icon: 'check', label: 'Reconciliation Management' },
  { page: 'refunds', icon: 'clipboard', label: 'Refund & Dispute Management' },
  { page: 'merchants', icon: 'users', label: 'Merchant Management' },
  { page: 'transactions', icon: 'card', label: 'Global Transaction Monitoring' },
  { page: 'risk', icon: 'alert', label: 'Risk & Fraud Monitoring', riskBadge: true },
  { page: 'audit', icon: 'clipboard', label: 'Audit Logs & Security Center' },
  { page: 'alerts', icon: 'bell', label: 'Notifications & Alerts' },
  { page: 'admin-users', icon: 'users', label: 'Admin Users & Roles' },
  { page: 'settings', icon: 'gear', label: 'Settings' },
  { page: 'monitor', icon: 'gear', label: 'System Monitor' },
];

export default function Sidebar({ activePage }) {
  const { drawerOpen, setDrawer, riskBadge, systemHealth, adminProfile } = useApp();
  const userMenuTrigger = useMenuTrigger('profile', 'user');
  const { name, avatar } = useAdminIdentity();

  return (
    <aside className={`sidebar${drawerOpen ? ' is-open' : ''}`} id="sidebar" aria-label="Primary">
      <div className="sidebar__brand">
        <BrandLogo />
        <div>
          <div className="brand-name">Purpose<br />Gateway</div>
          <span className="brand-tag">Admin Panel</span>
        </div>
        <button className="icon-btn sidebar__close" id="sidebarClose" aria-label="Close menu" onClick={() => setDrawer(false)}><Icon name="x" /></button>
      </div>

      <nav className="nav" id="nav">
        {NAV_ITEMS.map((item) => (
          <a key={item.page} href={`#${item.page}`} className={`nav__item${activePage === item.page ? ' is-active' : ''}`}>
            <Icon name={item.icon} /><span>{item.label}</span>
            {item.riskBadge && <b className="nav__badge" id="navRiskBadge" hidden={!riskBadge}>{nfIN.format(riskBadge)}</b>}
          </a>
        ))}
      </nav>

      <div className="health-card" id="systemHealth" data-status={systemHealth?.status}>
        <Icon name="shield" className="health-card__icon" />
        <strong>{systemHealth?.title || 'System status'}</strong>
        <p>{systemHealth?.description || 'Operational status is available in System Monitor'}</p>
        <svg className="health-card__wave" viewBox="0 0 180 40" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 26 C12 26 16 22 24 24 S36 30 44 26 S54 10 60 8 S68 34 74 32 S84 18 92 20 S104 30 112 26 S124 18 132 22 S146 28 156 24 S172 20 180 22" fill="none" stroke="#22e39a" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </div>

      <div className="sidebar__user">
        <button className="user-chip" id="userMenuBtn" {...userMenuTrigger}>
          <span className="avatar avatar--lg">{avatar}</span>
          <span className="user-chip__text"><strong>{name}</strong><small>{adminProfile?.role || "Admin"}</small></span>
          <Icon name="chevron" className="chev" />
        </button>
      </div>
    </aside>
  );
}
