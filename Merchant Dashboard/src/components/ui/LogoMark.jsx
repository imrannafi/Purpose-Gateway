/**
 * Payment provider brand marks. bKash, Nagad, Rocket and Upay use the supplied
 * logo files; the rest are lightweight stand-in SVGs. A provider-supplied
 * `logoUrl` (payment_providers.logo_url) always takes precedence.
 */
const ORIGINAL_LOGOS = {
  bkash: "assets/images/payment-providers/bkash.jpg",
  nagad: "assets/images/payment-providers/nagad.png",
  rocket: "assets/images/payment-providers/rocket.png",
  upay: "assets/images/payment-providers/upay.jpg",
};

const SVG_LOGOS = {
  bkash: () => (
    <svg viewBox="0 0 24 24"><path fill="#E2136E" d="M2.5 4.5 12 11 8 21.5z" /><path fill="#B80E58" d="M12 11 21.5 3 18 16z" /><path fill="#F25A97" d="M12 11l6 5-10 5.5z" /></svg>
  ),
  nagad: () => (
    <svg viewBox="0 0 24 24"><circle cx="12" cy="13.2" r="8.6" fill="#F26522" /><path d="M12 8a5.2 5.2 0 1 0 5.2 5.2" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" /><path d="M12 11a2.2 2.2 0 1 0 2.2 2.2" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" /><path d="M8.3 3.6c2.4-1.6 5.3-1.4 7.4.6" stroke="#ED1C24" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>
  ),
  rocket: () => (
    <svg viewBox="0 0 24 24"><path fill="#8C3494" d="M2 19 6.4 7h3.1L5.1 19zM8 19l4.4-12h3.1L11.1 19z" /><path fill="#5B2C83" d="M14 19l4.4-12h3.1L17.1 19z" /><path fill="#F7941D" d="M18.4 7 22 3.5l-.5 3.5z" /></svg>
  ),
  card: () => (
    <svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="3.5" fill="#2B5CF6" /><rect x="2" y="8.5" width="20" height="2.6" fill="#0B1433" opacity=".55" /><rect x="5" y="14" width="6" height="2" rx="1" fill="#fff" /><circle cx="17.5" cy="15" r="1.6" fill="#93C5FD" /></svg>
  ),
  upay: () => (
    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="#FFC20E" /><path d="M8 8v4.5a4 4 0 0 0 8 0V8" fill="none" stroke="#0A3D91" strokeWidth="2.6" strokeLinecap="round" /></svg>
  ),
  bank: () => (
    <svg viewBox="0 0 24 24"><path fill="#0F766E" d="M12 2.5 21.5 7.5v1.5h-19V7.5z" /><path fill="#14B8A6" d="M4.5 10.5h2.5v7H4.5zm6.25 0h2.5v7h-2.5zm6.25 0h2.5v7H17z" /><rect x="2.5" y="18.5" width="19" height="2.5" rx="1" fill="#0F766E" /></svg>
  ),
  visa: () => (
    <svg viewBox="0 0 48 16"><text x="24" y="14" textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight="900" fontStyle="italic" fontSize="16" fill="#1A1F71" letterSpacing="-.5">VISA</text></svg>
  ),
  mastercard: () => (
    <svg viewBox="0 0 24 24"><circle cx="9" cy="12" r="6" fill="#EB001B" /><circle cx="15" cy="12" r="6" fill="#F79E1B" fillOpacity=".9" /><path d="M12 6.8a6 6 0 0 1 0 10.4 6 6 0 0 1 0-10.4z" fill="#FF5F00" /></svg>
  ),
};

export default function LogoMark({ code, logoUrl }) {
  if (logoUrl) return <img className="brand-logo" src={logoUrl} alt="" loading="lazy" decoding="async" />;
  const src = ORIGINAL_LOGOS[code];
  if (src) return <img className={`brand-logo brand-logo--${code}`} src={src} alt="" loading="lazy" decoding="async" />;
  const Svg = SVG_LOGOS[code];
  return Svg ? <Svg /> : null;
}
