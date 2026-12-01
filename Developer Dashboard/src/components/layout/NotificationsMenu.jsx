import Icon from "../common/Icon";
import { api } from "../../api/client";
import { usePortal } from "../../context/PortalContext";
import { timeAgo } from "../../lib/format";

const NOTIF_ICON = { warning: "i-alert", success: "i-check", info: "i-package" };

export default function NotificationsMenu() {
  const { notifications, setNotifications, popover, togglePopover, openView } = usePortal();
  const open = popover === "notif";
  const list = notifications || [];
  const unread = list.filter((n) => !n.is_read).length;

  const onItem = (n) => {
    if (!n.is_read) api.markNotificationRead(n.id).then(setNotifications);
    if (n.link) openView(n.link);
  };

  return (
    <div className="notif">
      <button
        className="icon-btn icon-btn--round"
        id="notifBtn"
        aria-label={"Notifications" + (unread ? " (" + unread + " unread)" : "")}
        aria-haspopup="true"
        aria-expanded={open ? "true" : "false"}
        onClick={(e) => { e.stopPropagation(); togglePopover("notif"); }}
      >
        <Icon id="i-bell" />
        {/* Before the list loads the badge shows "0" without data-count, as the original markup did. */}
        <span className="badge-count" id="notifCount" data-count={notifications ? unread : undefined}>
          {notifications ? (unread ? String(unread) : "") : "0"}
        </span>
      </button>
      <div className="menu menu--panel" id="notifPanel" hidden={!open} data-popover="notif">
        <div className="menu__head">
          <strong>Notifications</strong>
          <button className="link-btn" id="markAllRead" onClick={() => api.markAllNotificationsRead().then(setNotifications)}>Mark all as read</button>
        </div>
        <ul className="notif__list" id="notifList">
          {list.length ? list.map((n) => (
            <li
              key={n.id}
              className={"notif__item" + (n.is_read ? "" : " is-unread")}
              data-id={n.id}
              data-link={n.link}
              style={n.link ? { cursor: "pointer" } : undefined}
              onClick={() => onItem(n)}
            >
              <span className={"notif__icon notif__icon--" + n.type}><Icon id={NOTIF_ICON[n.type] || "i-bell"} className="icon--sm" /></span>
              <div>
                <strong>{n.title}</strong>
                <p>{n.body}</p>
                <time dateTime={n.created_at}>{timeAgo(n.created_at)}</time>
              </div>
            </li>
          )) : <li className="search__empty">You&apos;re all caught up.</li>}
        </ul>
      </div>
    </div>
  );
}
