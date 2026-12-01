import Icon from "../common/Icon";
import SearchBar from "./SearchBar";
import NotificationsMenu from "./NotificationsMenu";
import { usePortal } from "../../context/PortalContext";

export default function Topbar() {
  const { user, sandbox, toggleSandbox, drawerOpen, setDrawer, isDrawerMode, togglePopover, refs } = usePortal();

  const onAvatar = (e) => {
    e.stopPropagation();
    if (isDrawerMode) {
      setDrawer(true);
      setTimeout(() => togglePopover("profile", true), 280);
    } else {
      togglePopover("profile");
    }
  };

  return (
    <header className="topbar">
      <button className="icon-btn topbar__menu" id="menuBtn" ref={refs.menuBtn} aria-label="Open menu" aria-controls="sidebar" aria-expanded={drawerOpen ? "true" : "false"} onClick={() => setDrawer(true)}>
        <Icon id="i-menu" />
      </button>

      <SearchBar />

      <div className="topbar__actions">
        <label className="sandbox-pill" htmlFor="sandboxToggle">
          <span className="dot dot--green dot--pulse"></span>
          <span className="sandbox-pill__label">Sandbox <span className="hide-xs">Mode</span></span>
          <input type="checkbox" id="sandboxToggle" className="switch" role="switch" checked={sandbox} onChange={(e) => toggleSandbox(e.target.checked)} />
        </label>

        <NotificationsMenu />

        <button className="avatar avatar--dark" id="topAvatar" aria-label="Account" title={user ? user.full_name : undefined} onClick={onAvatar}>
          {user ? user.full_name.charAt(0).toUpperCase() : "I"}
        </button>
      </div>
    </header>
  );
}
