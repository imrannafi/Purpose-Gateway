import Icon from '../common/Icon.jsx';
import GlobalSearch from './GlobalSearch.jsx';
import NotificationsMenu from './NotificationsMenu.jsx';
import { Menu, useMenuTrigger } from './Dropdown.jsx';
import { useAdminIdentity } from './AdminAvatar.jsx';
import { useApp } from '../../context/AppContext.jsx';

export default function Topbar() {
  const { drawerOpen, setDrawer, theme, toggleTheme } = useApp();
  const profileTrigger = useMenuTrigger('profile', 'profile');
  const { name, avatar } = useAdminIdentity();
  const dark = theme === 'dark';

  return (
    <header className="topbar">
      <button
        className="icon-btn menu-btn"
        id="menuBtn"
        aria-label="Open menu"
        aria-controls="sidebar"
        aria-expanded={String(drawerOpen)}
        onClick={(event) => { event.stopPropagation(); setDrawer(true); }}
      >
        <Icon name="menu" />
      </button>

      <GlobalSearch />

      <div className="topbar__actions">
        <NotificationsMenu />
        <button className="icon-btn icon-btn--round" id="themeBtn" aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggleTheme}>
          <Icon name={dark ? 'moon' : 'sun'} />
        </button>
        <div className="dropdown">
          <button className="profile-btn" id="profileBtn" {...profileTrigger}>
            <span className="avatar">{avatar}</span><span className="profile-btn__name">{name}</span><Icon name="chevron" className="chev" />
          </button>
          <Menu id="profileMenu" menuId="profile">
            <a href="#profile"><Icon name="user" />My Profile</a>
            <a href="#settings"><Icon name="gear" />Settings</a>
            <hr />
            <a href="#logout" className="danger"><Icon name="logout" />Log out</a>
          </Menu>
        </div>
      </div>
    </header>
  );
}
