/* Built-in product illustration used when an item has no image_url. */
export default function LaptopIllustration() {
  return (
    <svg viewBox="0 0 120 80" aria-hidden="true">
    <defs>
      <linearGradient id="scr" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#1b0b3a"/><stop offset=".45" stopColor="#6b2fd6"/><stop offset=".7" stopColor="#c37bff"/><stop offset="1" stopColor="#2a0f5c"/>
      </linearGradient>
      <linearGradient id="base" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e9ebf0"/><stop offset="1" stopColor="#a9aebb"/></linearGradient>
    </defs>
    <rect x="18" y="6" width="84" height="56" rx="4" fill="#2b2d33"/>
    <rect x="21" y="9" width="78" height="50" rx="2" fill="url(#scr)"/>
    <path d="M21 50c18-16 30-30 78-36v10C64 26 46 38 34 59H21Z" fill="#fff" opacity=".12"/>
    <path d="M40 59c10-18 26-32 59-38v4C72 30 56 42 48 59Z" fill="#fff" opacity=".18"/>
    <rect x="57" y="9" width="6" height="2" rx="1" fill="#111"/>
    <path d="M6 62h108l-4 7a4 4 0 0 1-3.5 2h-93A4 4 0 0 1 10 69Z" fill="url(#base)"/>
    <rect x="50" y="62" width="20" height="2.5" rx="1.2" fill="#8b909c"/>
  </svg>
  );
}
