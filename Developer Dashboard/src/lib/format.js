export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function trimZeros(s) {
  return s.replace(/\.0+$|(\.\d*?)0+$/, "$1");
}

export function fmtCompact(n) {
  if (n >= 1e6) return trimZeros((n / 1e6).toFixed(n >= 1e7 ? 1 : 2)) + "M";
  if (n >= 1e3) return trimZeros((n / 1e3).toFixed(1)) + "K";
  return String(n);
}

export function fmtMs(ms) {
  return ms >= 1000 ? trimZeros((ms / 1000).toFixed(1)) + "s" : ms + "ms";
}

/** "2026-11-17" → "Nov 17" (UTC) */
export function fmtDay(iso) {
  const d = new Date(iso + "T00:00:00Z");
  return MONTHS[d.getUTCMonth()] + " " + d.getUTCDate();
}

/** ISO timestamp → "Mar 2, 2026" */
export function fmtDate(iso) {
  const d = new Date(iso);
  return MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear();
}

export function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  return Math.floor(s / 86400) + "d ago";
}

/** milliseconds → "m:ss" */
export function fmtClock(ms) {
  const s = Math.round(ms / 1000);
  return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
}

export function initials(name) {
  return name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
}
