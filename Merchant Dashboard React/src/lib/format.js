import { now } from "../services/api.js";

/* Formatting helpers shared by every view. Money is always in minor units (poisha). */
export const TZ = "Asia/Dhaka";
export const nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export const nf2 = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (minor, decimals = false) => "৳ " + (decimals ? nf2 : nf0).format(minor / 100);
export const moneyTight = (minor) => "৳" + nf0.format(minor / 100);
export const dtDate = new Intl.DateTimeFormat("en-US", { timeZone: TZ, month: "short", day: "numeric", year: "numeric" });
export const dtTime = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
export const dateTime = (iso) => `${dtDate.format(new Date(iso))} • ${dtTime.format(new Date(iso))}`;

export const STATUS_LABEL = { success: "Success", failed: "Failed", pending: "Pending", processing: "Processing", refunded: "Refunded", partially_refunded: "Partly refunded", cancelled: "Cancelled" };

export const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function timeAgo(iso) {
  const s = Math.max(0, (now() - new Date(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + " min ago";
  if (s < 86400) return Math.floor(s / 3600) + " h ago";
  const d = Math.floor(s / 86400);
  return d === 1 ? "yesterday" : d < 30 ? d + " days ago" : dtDate.format(new Date(iso));
}

export function initials(name) {
  return String(name || "Merchant").trim().split(/\s+/).filter(Boolean).map((part) => part[0]).slice(0, 2).join("").toUpperCase() || "M";
}

/* Revenue-series helpers (dashboard + analytics charts) */
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const longDate = new Intl.DateTimeFormat("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const monthShort = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

export function toChartPoints(series) {
  return series.points.map((p) => {
    const d = new Date(p.date.length === 7 ? p.date + "-01T00:00:00Z" : p.date + "T00:00:00Z");
    return series.granularity === "month"
      ? { label: monthShort.format(d), full: monthLong.format(d), value: p.value_minor }
      : { label: shortDate.format(d), full: longDate.format(d), value: p.value_minor };
  });
}

/** Parse a user-typed money string ("1,250.50") into minor units, or null when invalid. */
export function parseMoneyInput(text) {
  const amountText = String(text).trim().replace(/,/g, "");
  const minor = Math.round(Number(amountText) * 100);
  if (!/^\d+(\.\d{1,2})?$/.test(amountText) || !Number.isSafeInteger(minor) || minor <= 0) return null;
  return minor;
}

/** Keep only digits and a single decimal point (withdraw / payment-link amount inputs). */
export const sanitizeDecimal = (value) => value.replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
