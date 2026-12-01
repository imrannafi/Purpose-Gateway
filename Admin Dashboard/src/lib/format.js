/* Formatting helpers shared by every view. */

export const nfIN = new Intl.NumberFormat('en-IN');
export const money = new Intl.NumberFormat('en-BD', { style: 'currency', currency: 'BDT', maximumFractionDigits: 0 });

export const DEFAULT_DISPLAY_SETTINGS = { timeZone: 'Asia/Dhaka', dateFormat: 'medium', defaultRange: '30d' };

// Current display preferences (time zone / date format). Kept in sync by AppContext
// so that every formatter call reads the latest saved admin settings.
let displaySettings = { ...DEFAULT_DISPLAY_SETTINGS };
export function setDisplaySettings(settings) { displaySettings = { ...settings }; }
export function getDisplaySettings() { return displaySettings; }

export function timeAgo(iso) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso)) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60); if (h < 24) return `${h} hour${h > 1 ? 's' : ''} ago`;
  const d = Math.round(h / 24); return `${d} day${d > 1 ? 's' : ''} ago`;
}

export function fmtDateTime(iso, settings = displaySettings) {
  const d = new Date(iso);
  const timeZone = settings.timeZone;
  const dateOptions = settings.dateFormat === 'numeric'
    ? { day: '2-digit', month: '2-digit', year: 'numeric' }
    : settings.dateFormat === 'iso'
      ? { year: 'numeric', month: '2-digit', day: '2-digit' }
      : { month: 'short', day: 'numeric', year: 'numeric' };
  const locale = settings.dateFormat === 'iso' ? 'en-CA' : settings.dateFormat === 'numeric' ? 'en-GB' : 'en-US';
  const date = d.toLocaleDateString(locale, { ...dateOptions, timeZone });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone });
  return `${date} · ${time}`;
}

export const capitalize = (value) => value[0].toUpperCase() + value.slice(1);

export const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
