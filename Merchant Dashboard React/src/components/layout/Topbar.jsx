import { forwardRef } from "react";
import Icon from "../ui/Icon.jsx";
import Dropdown from "../ui/Dropdown.jsx";
import NotificationsPanel from "./NotificationsPanel.jsx";
import { SECTIONS, useRoute } from "../../context/RouteContext.jsx";
import { useAppData } from "../../context/AppDataContext.jsx";

export const RANGE_OPTIONS = [
  { value: "today", label: "Today" },
  { value: "last_7_days", label: "Last 7 Days" },
  { value: "last_30_days", label: "Last 30 Days" },
  { value: "last_90_days", label: "Last 90 Days" },
];

const Topbar = forwardRef(function Topbar({ drawerOpen, onOpenDrawer, range, onRangeChange }, menuBtnRef) {
  const { name, tick } = useRoute();
  const { firstName } = useAppData();
  const section = SECTIONS[name];

  return (
    <header className="topbar">
      <button className="icon-btn topbar__menu" id="menuBtn" ref={menuBtnRef} aria-label="Open menu" aria-controls="sidebar" aria-expanded={drawerOpen ? "true" : "false"} onClick={onOpenDrawer}><Icon id="i-menu" /></button>
      <div className="topbar__title">
        {section ? (
          <h1 id="pageTitle">{section.title}</h1>
        ) : (
          // Keyed on the route tick so the wave animation replays each time the dashboard is opened.
          <h1 id="pageTitle" key={tick}>Welcome back, <span id="firstName">{firstName}</span>! <span className="wave" aria-hidden="true">👋</span></h1>
        )}
        <p id="pageSubtitle">{section ? section.sub : "Here's what's happening with your payments today."}</p>
      </div>
      <div className="topbar__actions">
        <Dropdown
          popKey="range"
          wrapperId="rangeDropdown"
          hidden={name !== "dashboard"}
          buttonClassName="pill-btn"
          buttonId="rangeBtn"
          menuId="rangeMenu"
          options={RANGE_OPTIONS}
          value={range}
          onSelect={onRangeChange}
          focusOnSelect
          renderTrigger={(label) => (
            <>
              <Icon id="i-calendar" className="pill-btn__icon" />
              <span id="rangeLabel">{label}</span>
              <Icon id="i-chevron-down" className="pill-btn__chev" />
            </>
          )}
        />
        <NotificationsPanel />
      </div>
    </header>
  );
});

export default Topbar;
