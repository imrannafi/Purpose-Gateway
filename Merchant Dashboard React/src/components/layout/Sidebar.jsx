import { forwardRef } from "react";
import Icon from "../ui/Icon.jsx";
import Avatar from "../ui/Avatar.jsx";
import { useNav } from "../../hooks/index.js";
import { usePopover } from "../../context/PopoverContext.jsx";
import { useAppData } from "../../context/AppDataContext.jsx";
import { useActions } from "../../context/ActionsContext.jsx";

const NAV_ITEMS = [
  { name: "dashboard", icon: "i-home", label: "Dashboard" },
  { name: "transactions", icon: "i-receipt", label: "Transactions" },
  { name: "refunds", icon: "i-swap", label: "Refund Management" },
  { name: "reconciliation", icon: "i-check", label: "Reconciliation Center" },
  { name: "payment-links", icon: "i-link", label: "Payment Links" },
  { name: "analytics", icon: "i-bars", label: "Analytics" },
  { name: "payouts", icon: "i-payout", label: "Payouts" },
  { name: "payment-methods", icon: "i-wallet", label: "Payment Management" },
  { name: "profile", icon: "i-user", label: "Business Profile" },
  { name: "settings", icon: "i-gear", label: "Settings" },
  { name: "support", icon: "i-help", label: "Support" },
];

function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="pgLogo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b8cff" /><stop offset="1" stopColor="#1f4fe0" />
        </linearGradient>
      </defs>
      <path fill="url(#pgLogo)" d="M18 6h22c11 0 18 7 18 17s-7 17-18 17h-9l-3.6 17H14.6L23.2 17h-8.7z" />
      <path fill="#0b1433" d="M31.6 17h8c4.4 0 7.2 2.6 7.2 6.3S44 29.7 39.6 29.7h-10.6z" />
    </svg>
  );
}

function ProfileMenu() {
  const { user } = useAppData();
  const { logout } = useActions();
  const nav = useNav();
  const { open, toggle, triggerRef, panelRef } = usePopover("profile");
  return (
    <div className="profile">
      <button className="profile__btn" id="profileBtn" ref={triggerRef} aria-haspopup="menu" aria-expanded={open ? "true" : "false"} aria-controls="profileMenu" onClick={() => toggle()}>
        <Avatar id="profileAvatar" />
        <span className="profile__meta">
          <span className="profile__name" id="profileName">{user ? user.full_name : "Imran Un Nafi"}</span>
          <span className="profile__role" id="profileRole">{user ? user.display_title : "Merchant"}</span>
        </span>
        <Icon id="i-chevron-down" className="profile__chev" />
      </button>
      <div className="menu menu--up" id="profileMenu" role="menu" hidden={!open} ref={panelRef}>
        <button className="menu__item" role="menuitem" onClick={(e) => nav("profile", e)}><Icon id="i-user" />My profile</button>
        <button className="menu__item" role="menuitem" onClick={(e) => nav("settings", e)}><Icon id="i-gear" />Account settings</button>
        <hr className="menu__sep" />
        <button className="menu__item menu__item--danger" role="menuitem" onClick={logout}><Icon id="i-logout" />Log out</button>
      </div>
    </div>
  );
}

const Sidebar = forwardRef(function Sidebar({ current, open, onClose }, closeRef) {
  const nav = useNav();
  return (
    <aside className={"sidebar" + (open ? " is-open" : "")} id="sidebar" aria-label="Main navigation">
      <div className="sidebar__head">
        <a className="brand" href="#dashboard" aria-label="Purpose Gateway home" onClick={(e) => nav("dashboard", e)}>
          <BrandMark />
          <span className="brand__name">Purpose<br />Gateway</span>
        </a>
        <button className="icon-btn sidebar__close" id="sidebarClose" aria-label="Close menu" ref={closeRef} onClick={onClose}><Icon id="i-x" /></button>
      </div>

      <nav className="nav">
        {NAV_ITEMS.map((item) => (
          <a key={item.name} className={"nav__item" + (current === item.name ? " is-active" : "")} href={`#${item.name}`} aria-current={current === item.name ? "page" : undefined} onClick={(e) => nav(item.name, e)}>
            <Icon id={item.icon} /><span>{item.label}</span>
          </a>
        ))}
      </nav>

      <ProfileMenu />
    </aside>
  );
});

export default Sidebar;
