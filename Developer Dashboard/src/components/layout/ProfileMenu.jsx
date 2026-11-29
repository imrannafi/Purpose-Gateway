import Icon from "../common/Icon";
import HashLink from "../common/HashLink";
import { usePortal } from "../../context/PortalContext";
import { initials } from "../../lib/format";

export default function ProfileMenu() {
  const { user, popover, togglePopover } = usePortal();
  const open = popover === "profile";

  return (
    <div className="profile" id="profile">
      <button
        className="profile__btn"
        id="profileBtn"
        aria-haspopup="menu"
        aria-expanded={open ? "true" : "false"}
        onClick={(e) => { e.stopPropagation(); togglePopover("profile"); }}
      >
        <span className="avatar avatar--photo" id="profileAvatar">{user ? initials(user.full_name) : "IN"}</span>
        <span className="profile__meta">
          <span className="profile__name" id="profileName">{user ? user.full_name : "—"}</span>
          <span className="profile__role" id="profileRole">{user ? user.role_label : "—"}</span>
        </span>
        <Icon id="i-chevron-down" className="profile__chev" />
      </button>
      <div className="menu menu--up" id="profileMenu" role="menu" hidden={!open} data-popover="profile">
        <HashLink href="#account" role="menuitem" className="menu__item"><Icon id="i-user" className="icon--sm" />Account</HashLink>
        <HashLink href="#settings" role="menuitem" className="menu__item"><Icon id="i-settings" className="icon--sm" />Settings</HashLink>
        <hr className="menu__sep" />
        <HashLink href="#logout" role="menuitem" className="menu__item menu__item--danger"><Icon id="i-logout" className="icon--sm" />Sign out</HashLink>
      </div>
    </div>
  );
}
