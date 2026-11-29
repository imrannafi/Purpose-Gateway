import Icon from "../common/Icon";
import HashLink from "../common/HashLink";

function RocketArt() {
  return (
    <svg className="promo__art" viewBox="0 0 160 110" aria-hidden="true">
      <defs>
        <linearGradient id="rkBody" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset="1" stopColor="#c7d2fe" /></linearGradient>
        <linearGradient id="rkFlame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fde047" /><stop offset="1" stopColor="#f97316" /></linearGradient>
        <radialGradient id="rkGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#6366f1" stopOpacity=".7" /><stop offset="1" stopColor="#6366f1" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="80" cy="92" rx="70" ry="14" fill="url(#rkGlow)" />
      <ellipse cx="80" cy="92" rx="46" ry="7" fill="none" stroke="#818cf8" strokeOpacity=".5" />
      <g transform="rotate(40 82 52)">
        <path d="M82 6c14 10 20 30 16 52H66c-4-22 2-42 16-52z" fill="url(#rkBody)" />
        <circle cx="82" cy="32" r="8" fill="#3b5bfd" stroke="#1e3a8a" strokeWidth="3" />
        <path d="M66 46l-12 16 14-2z" fill="#3b5bfd" />
        <path d="M98 46l12 16-14-2z" fill="#3b5bfd" />
        <path d="M70 58h24l-4 8H74z" fill="#6366f1" />
        <path d="M75 66h14c0 10-7 22-7 22s-7-12-7-22z" fill="url(#rkFlame)" />
      </g>
      <circle cx="22" cy="24" r="1.5" fill="#fff" /><circle cx="140" cy="18" r="1.2" fill="#fff" /><circle cx="132" cy="62" r="1.5" fill="#a5b4fc" /><circle cx="30" cy="66" r="1" fill="#fff" />
    </svg>
  );
}

export default function Promo() {
  return (
    <div className="promo">
      <RocketArt />
      <h3 className="promo__title">Build. Integrate. Grow.</h3>
      <p className="promo__text">Power your business with Purpose Gateway.</p>
      <HashLink href="#guide" className="btn btn--blue btn--pill">Get Started <Icon id="i-arrow-right" className="icon--sm" /></HashLink>
    </div>
  );
}
