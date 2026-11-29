/* Formatting helpers (money in minor units, Bangladeshi mobile numbers). */
const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });

export const money = (minor) => "৳ " + nf.format((minor || 0) / 100);
export const toMinor = (major) => Math.round((parseFloat(major) || 0) * 100);
export const initials = (name) =>
  (name || "?").trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";

/** Digits after +880 (leading 0 / 880 stripped). */
export const bdDigits = (v, max = 10) => {
  let d = String(v || "").replace(/\D/g, "");
  if (d.startsWith("880")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return d.slice(0, max);
};
/** 1712345678 → 1712-345678, 17123456789 → 1712-345678-9 */
export const formatBd = (d) =>
  d.length > 10 ? `${d.slice(0, 4)}-${d.slice(4, 10)}-${d.slice(10)}` : d.length > 4 ? `${d.slice(0, 4)}-${d.slice(4)}` : d;
export const displayPhone = (d) => "+880 " + formatBd(d);
export const maskPhone = (d) => (d.length >= 8 ? `+880 ${d.slice(0, 2)}**-***${d.slice(-3)}` : "+880 " + d);
export const isBdMobile = (d) => /^1[3-9]\d{8}$/.test(d);

export const cx = (...parts) => parts.filter(Boolean).join(" ");
