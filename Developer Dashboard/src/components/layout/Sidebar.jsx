import Icon from "../common/Icon";
import HashLink from "../common/HashLink";
import Promo from "./Promo";
import ProfileMenu from "./ProfileMenu";
import { usePortal } from "../../context/PortalContext";

const NAV_ITEMS = [
  { href: "#portal", icon: "i-code", label: "Developer Portal", primary: true },
  { href: "#docs", icon: "i-doc", label: "API Documentation" },
  { href: "#keys", icon: "i-key", label: "API Keys" },
  { href: "#webhooks", icon: "i-webhook", label: "Webhooks" },
  { href: "#sdks", icon: "i-package", label: "SDK & Libraries" },
  { href: "#guide", icon: "i-guide", label: "Integration Guide" },
  { href: "#sandbox", icon: "i-command", label: "Sandbox" },
  { href: "#analytics", icon: "i-chart", label: "Analytics" },
  { href: "#support", icon: "i-help", label: "Support" }
];

function BrandMark() {
  return (
    <svg className="brand__mark" viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="brandA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#60a5fa" /><stop offset="1" stopColor="#2563eb" /></linearGradient>
        <linearGradient id="brandB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8b5cf6" /><stop offset="1" stopColor="#6d28d9" /></linearGradient>
      </defs>
      <path fill="url(#brandA)" d="M14 4h16a13 13 0 0 1 0 26h-8.5l3-8H30a5 5 0 0 0 0-10H19.6z" />
      <path fill="url(#brandB)" d="M14 4h7.6L12.4 44H4.6z" />
    </svg>
  );
}

export default function Sidebar() {
  const { drawerOpen, setDrawer, navActive, refs } = usePortal();

  return (
    <>
      <aside className={"sidebar" + (drawerOpen ? " is-open" : "")} id="sidebar" aria-label="Main navigation">
        <div className="sidebar__inner">
          <div className="sidebar__head">
            <a href="#" className="brand" aria-label="Purpose Gateway home" onClick={(e) => e.preventDefault()}>
              <BrandMark />
              <span className="brand__name">Purpose<br />Gateway</span>
            </a>
            <button
              className="icon-btn icon-btn--ghost sidebar__close"
              id="sidebarClose"
              ref={refs.sidebarClose}
              aria-label="Close menu"
              onClick={() => { setDrawer(false); refs.menuBtn.current && refs.menuBtn.current.focus(); }}
            >
              <Icon id="i-x" />
            </button>
          </div>

          <nav className="nav" id="mainNav">
            {NAV_ITEMS.map((item) => {
              const active = navActive === item.href;
              return (
                <HashLink
                  key={item.href}
                  href={item.href}
                  isNav
                  className={"nav__item" + (item.primary ? " nav__item--primary" : "") + (active ? " is-active" : "")}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon id={item.icon} />{item.label}
                </HashLink>
              );
            })}
          </nav>

          <Promo />
          <ProfileMenu />
        </div>
      </aside>
      <div className="scrim" id="scrim" hidden={!drawerOpen} onClick={() => setDrawer(false)}></div>
    </>
  );
}
