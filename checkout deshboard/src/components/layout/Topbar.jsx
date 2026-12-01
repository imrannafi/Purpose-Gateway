import AccountMenu from "./AccountMenu.jsx";

export default function Topbar() {
  return (
    <header className="topbar">
      <a className="brand" href="#" aria-label="Purpose Gateway home">
        <svg className="brand__logo" viewBox="0 0 48 56" aria-hidden="true">
          <defs>
            <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#3c8bff" /><stop offset="1" stopColor="#0d3fd9" />
            </linearGradient>
          </defs>
          <path d="M6 4h20a16 16 0 0 1 0 32H18v14a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z" fill="url(#logo-g)" />
          <path d="M18 16h8a4 4 0 0 1 0 8h-8Z" fill="#fff" />
          <path d="M2 36c6-6 14-7 22-5" stroke="#8fc0ff" strokeWidth="3" fill="none" opacity=".7" />
        </svg>
        <span className="brand__name">Purpose <span>Gateway</span></span>
      </a>
      <span className="topbar__divider" aria-hidden="true"></span>
      <p className="topbar__tagline">Secure <i>•</i> Fast <i>•</i> Reliable</p>

      <div className="topbar__right">
        <div className="secure-pill">
          <svg className="secure-pill__icon"><use href="#i-shield" /></svg>
          <div>
            <strong>Your payment is secure</strong>
            <span>Powered by Purpose Gateway</span>
          </div>
        </div>
        <span className="topbar__divider topbar__divider--right" aria-hidden="true"></span>
        <AccountMenu />
      </div>
    </header>
  );
}
