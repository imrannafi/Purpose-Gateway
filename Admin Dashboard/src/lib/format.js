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

/** Rounds a chart maximum up to a "nice" value (1, 2, 2.5, 5 × 10ⁿ) so small real datasets still scale well. */
export function niceMax(value, minimum = 1) {
  const max = Math.max(Number(value) || 0, minimum);
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= max) || 10;
  return step * magnitude;
}

/** Compact number label for chart axes (1.2k, 3.4m). */
export function compactNumber(value) {
  const abs = Math.abs(value);
  if (abs >= 1e6) return `${(value / 1e6).toFixed(abs % 1e6 ? 1 : 0)}m`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(abs % 1e3 ? 1 : 0)}k`;
  return nfIN.format(Math.round(value * 10) / 10);
}
