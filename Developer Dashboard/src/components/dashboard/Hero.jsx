import Icon from "../common/Icon";
import HashLink from "../common/HashLink";
import { usePortal } from "../../context/PortalContext";

function PlayGlyph() {
  return <svg viewBox="0 0 24 24"><polygon points="9 7 17 12 9 17" /></svg>;
}

function HeroArt() {
  return (
    <div className="hero__art" aria-hidden="true">
      <div className="orbit orbit--1"></div>
      <div className="orbit orbit--2"></div>
      <span className="spark" style={{ top: "12%", left: "22%" }}></span>
      <span className="spark" style={{ top: "70%", left: "8%" }}></span>
      <span className="spark" style={{ top: "20%", right: "6%" }}></span>
      <span className="spark" style={{ bottom: "12%", right: "30%" }}></span>
      <svg className="laptop" viewBox="0 0 260 190">
        <defs>
          <linearGradient id="lpScreen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#1e3a8a" /><stop offset="1" stopColor="#312e81" /></linearGradient>
          <linearGradient id="lpBody" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e0e7ff" /><stop offset="1" stopColor="#a5b4fc" /></linearGradient>
          <linearGradient id="lpCode" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#22d3ee" /><stop offset="1" stopColor="#3b82f6" /></linearGradient>
        </defs>
        <g transform="skewY(-8) translate(0 30)">
          <rect x="40" y="10" width="180" height="116" rx="10" fill="#c7d2fe" />
          <rect x="48" y="18" width="164" height="100" rx="5" fill="url(#lpScreen)" />
          <g fill="none" stroke="url(#lpCode)" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="108 50 90 68 108 86" />
            <polyline points="152 50 170 68 152 86" />
            <line x1="138" y1="44" x2="122" y2="92" />
          </g>
          <path d="M20 132h220l-18 26H38z" fill="url(#lpBody)" />
          <g fill="#818cf8" opacity=".55">
            <rect x="58" y="136" width="144" height="4" rx="2" /><rect x="62" y="143" width="136" height="4" rx="2" /><rect x="100" y="150" width="60" height="5" rx="2" />
          </g>
        </g>
      </svg>
      <div className="pay-card pay-card--visa1"><span className="visa">VISA</span></div>
      <div className="pay-card pay-card--visa2"><span className="visa">VISA</span></div>
      <div className="pay-card pay-card--bkash"><svg viewBox="0 0 24 24" className="pay-card__glyph"><path fill="#e2136e" d="M4 4l9 3-3 5 8-2-3 10-2-6-6 3 2-6z" /></svg><span>bKash</span></div>
      <div className="pay-card pay-card--nagad"><svg viewBox="0 0 24 24" className="pay-card__glyph"><circle cx="12" cy="12" r="9" fill="#f6921e" /><path d="M9 7v10M9 7l6 10V7" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg><span>Nagad</span></div>
      <div className="pay-card pay-card--rocket"><span className="rocket-word">Rocket</span></div>
    </div>
  );
}

export default function Hero() {
  const { setTutorialOpen, refs } = usePortal();
  return (
    <section className="hero" aria-labelledby="heroTitle">
      <div className="hero__copy">
        <span className="chip chip--glass"><span className="chip__icon"><Icon id="i-zap" className="icon--sm icon--fill" /></span>Developer Portal</span>
        <h1 id="heroTitle">Integrate with Purpose Gateway</h1>
        <p>Secure, reliable and developer-friendly payment gateway for your business.</p>
        <div className="hero__cta">
          <HashLink href="#docs" className="btn btn--white btn--lg btn--pill"><Icon id="i-book" />Read API Docs<Icon id="i-arrow-right" className="icon--sm" /></HashLink>
          <button className="btn btn--outline-light btn--lg btn--pill" id="tutorialBtn" ref={refs.tutorialBtn} onClick={() => setTutorialOpen(true)}>
            <span className="play"><PlayGlyph /></span>Watch Tutorial
          </button>
        </div>
      </div>
      <HeroArt />
    </section>
  );
}
