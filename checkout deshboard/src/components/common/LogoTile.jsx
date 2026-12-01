import { useEffect, useState } from "react";
import { cachedLogo, resolveLogo } from "../../lib/logos.js";

/** Provider logo tile: official logo file if present, else a neutral initials badge. */
export default function LogoTile({ provider, className = "" }) {
  const [src, setSrc] = useState(() => cachedLogo(provider) || null);

  useEffect(() => {
    let on = true;
    setSrc(cachedLogo(provider) || null);
    resolveLogo(provider).then((s) => on && setSrc(s));
    return () => { on = false; };
  }, [provider]);

  if (!provider) {
    return <span className={`logo-tile ${className}`}><span className="logo-tile__mono" aria-hidden="true">?</span></span>;
  }
  return (
    <span className={`logo-tile ${className} is-hydrated${src ? " has-logo" : ""}`} data-logo={provider.code}>
      {src
        ? <img alt={provider.name + " logo"} decoding="async" src={src} />
        : <span className="logo-tile__mono" aria-hidden="true">{provider.name.replace(/[^A-Za-z]/g, "").slice(0, 2)}</span>}
    </span>
  );
}
