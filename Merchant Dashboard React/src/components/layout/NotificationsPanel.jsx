import { useCallback, useEffect, useState } from "react";
import api from "../../services/api.js";
import { timeAgo } from "../../lib/format.js";
import { usePopover } from "../../context/PopoverContext.jsx";
import { useAppData } from "../../context/AppDataContext.jsx";
import Icon from "../ui/Icon.jsx";

const TONE = {
  payout: ["i-payout", "var(--green-50)", "var(--green)"],
  payment_failed: ["i-alert", "var(--red-50)", "var(--red)"],
  gateway: ["i-link", "var(--amber-50)", "var(--amber)"],
  system: ["i-bars", "var(--primary-50)", "var(--primary)"],
};

export default function NotificationsPanel() {
  const { ready, reportInitError } = useAppData();
  const { open, toggle, triggerRef, panelRef } = usePopover("notifications");
  const [list, setList] = useState(null);

  const load = useCallback(async () => { setList(await api.listNotifications()); }, []);
  useEffect(() => { if (ready) load().catch(reportInitError); }, [ready, load, reportInitError]);

  const unread = list ? list.filter((n) => !n.read_at).length : 0;

  return (
    <div className="dropdown">
      <button className="icon-btn icon-btn--round" id="bellBtn" ref={triggerRef} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} aria-haspopup="dialog" aria-expanded={open ? "true" : "false"} onClick={() => toggle()}>
        <Icon id="i-bell" />
        <span className="badge-dot" id="bellDot" hidden={unread === 0}></span>
      </button>
      <div className="notif-panel" id="notifPanel" role="dialog" aria-label="Notifications" hidden={!open} ref={panelRef}>
        <div className="notif-panel__head">
          <strong>Notifications</strong>
          <button className="link-btn" id="markAllRead" onClick={async () => { await api.markAllNotificationsRead(); load(); }}>Mark all as read</button>
        </div>
        <ul className="notif-list" id="notifList">
          {list && (list.length ? list.map((n) => {
            const [ic, bg, fg] = TONE[n.type] || TONE.system;
            return (
              <li key={n.id} className={"notif " + (n.read_at ? "" : "is-unread")}>
                <span className="notif__icon" style={{ background: bg, color: fg }}><Icon id={ic} /></span>
                <div><div className="notif__title">{n.title}</div><div className="notif__body">{n.body}</div><div className="notif__time">{timeAgo(n.created_at)}</div></div>
              </li>
            );
          }) : <li className="notif muted">You're all caught up.</li>)}
        </ul>
      </div>
    </div>
  );
}
