import Icon from '../common/Icon.jsx';
import { Menu, useMenuTrigger } from './Dropdown.jsx';
import DataService from '../../services/dataService.js';
import { useApp } from '../../context/AppContext.jsx';
import { useAsync } from '../../hooks/useAsync.js';
import { timeAgo } from '../../lib/format.js';

const LEVEL_COLORS = { danger: 'var(--red)', warning: 'var(--orange)', info: 'var(--blue)' };

export default function NotificationsMenu() {
  const { ready, refreshKeys, refresh, toast, reportError } = useApp();
  const trigger = useMenuTrigger('notif');
  const [list] = useAsync(() => DataService.getNotifications(), [refreshKeys.notifications], { enabled: ready, onError: reportError('Failed to load dashboard data') });
  const unread = list ? list.filter((n) => !n.read).length : 3;

  const markAllRead = async () => {
    try {
      await DataService.markAllNotificationsRead();
      refresh('notifications', 'alerts');
    } catch (error) {
      console.error(error);
      toast('Unable to mark notifications as read');
    }
  };

  return (
    <div className="dropdown">
      <button className="icon-btn icon-btn--round" id="notifBtn" aria-label="Notifications" {...trigger}>
        <Icon name="bell" /><span className="dot-badge" id="notifCount" hidden={unread === 0}>{unread}</span>
      </button>
      <Menu id="notifMenu" menuId="notif" className="menu menu--wide">
        <div className="menu__head">Notifications <span><a className="link-btn" href="#alerts">Manage</a> <button className="link-btn" id="markRead" onClick={markAllRead}>Mark all read</button></span></div>
        <ul className="notif-list" id="notifList">
          {(list || []).map((n) => (
            <li key={n.id} className={n.read ? '' : 'unread'}>
              <span className="n-dot" style={{ background: LEVEL_COLORS[n.level] || LEVEL_COLORS.info }} />
              <div><p>{n.title}</p><small>{timeAgo(n.createdAt)}</small></div>
            </li>
          ))}
        </ul>
      </Menu>
    </div>
  );
}
