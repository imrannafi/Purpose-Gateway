import bkash from '../../assets/images/payment-providers/bkash.jpg';
import nagad from '../../assets/images/payment-providers/nagad.png';
import rocket from '../../assets/images/payment-providers/rocket.webp';
import upay from '../../assets/images/payment-providers/upay.webp';

const OFFICIAL_LOGOS = { bkash, nagad, rocket, upay };

/* Simplified brand glyphs used when no official logo image is available. */
const GLYPHS = {
  bkash: () => <svg viewBox="0 0 48 44"><path d="M4 8l20 9-6 18z" fill="#e2136e" /><path d="M24 17 44 4l-9 27z" fill="#c4105f" /><path d="M18 35l6-18 11 14z" fill="#f04d93" /><path d="M18 35l-4 8 9-6z" fill="#e2136e" /></svg>,
  nagad: () => <svg viewBox="0 0 48 44"><circle cx="24" cy="23" r="17" fill="#f15a29" /><circle cx="24" cy="23" r="12" fill="#fff" /><circle cx="24" cy="23" r="9" fill="#f7941d" /><path d="M24 14a9 9 0 0 1 9 9h-5a4 4 0 0 0-4-4z" fill="#ed1c24" /><circle cx="24" cy="23" r="3.2" fill="#fff" /><path d="M30 4c4 2 6 5 6 8-3-2-6-3-9-3z" fill="#ed1c24" /></svg>,
  rocket: () => <svg viewBox="0 0 64 44"><path d="M40 6l14-4-4 14-6 2-6-6z" fill="#8c3494" /><path d="M38 14l6 6-3 3-6-6z" fill="#b04aa8" /><text x="32" y="36" textAnchor="middle" fontFamily="Inter,Arial" fontWeight="800" fontSize="15" fill="#8c3494" letterSpacing="-.5">ROCKET</text><text x="12" y="16" fontFamily="Inter,Arial" fontWeight="700" fontSize="6" fill="#8c3494">ROCKET</text></svg>,
  visa: () => <svg viewBox="0 0 64 44"><text x="32" y="30" textAnchor="middle" fontFamily="Arial Black,Inter,Arial" fontWeight="900" fontStyle="italic" fontSize="22" style={{ fill: 'var(--visa-ink)' }} letterSpacing="-1">VISA</text></svg>,
  mastercard: () => <svg viewBox="0 0 48 44"><circle cx="17" cy="22" r="13" fill="#eb001b" /><circle cx="31" cy="22" r="13" fill="#f79e1b" /><path d="M24 11a13 13 0 0 1 0 22 13 13 0 0 1 0-22z" fill="#ff5f00" /></svg>,
};

export const hasProviderLogo = (code) => Boolean(OFFICIAL_LOGOS[code] || GLYPHS[code]);

/** Provider brand mark: official image when bundled, otherwise a simplified glyph (or nothing). */
export default function ProviderLogo({ code, className = '' }) {
  const src = OFFICIAL_LOGOS[code];
  if (src) return <img className={`provider-logo ${className}`} src={src} alt="" loading="lazy" decoding="async" />;
  const Glyph = GLYPHS[code];
  return Glyph ? <Glyph /> : null;
}
