import { useEffect, useLayoutEffect, useRef } from "react";
import { cx } from "../../../lib/format.js";
import { finePointer, reducedMotion } from "../../../lib/motion.js";
import { useReplay } from "../../../hooks/useReplay.js";
import { DEFAULT_GAPS } from "./cardUtils.js";

const BRAND_MARK = {
  visa: <span className="cb cb--visa">VISA</span>,
  mastercard: <span className="cb cb--mc"><i></i><i></i></span>,
  amex: <span className="cb cb--amex">AMEX</span>,
};

/**
 * Interactive 3D card preview. Mirrors number/name/expiry/CVV, flips for the
 * CVV, highlights the zone being edited, tilts with the pointer.
 * `focus` = { zone, on, tick }: each tick bump re-measures the highlight position.
 */
export default function Card3D(
  { stageRef, digits, prevDigits, brand, brandSeq, name, expiryDigits, cvvLen, flipped, processing, focus, introSeq }
) {
  const cardRef = useRef(null);
  const focusRef = useRef(null);
  const brandRef = useRef(null);

  useReplay(cardRef, "is-intro", introSeq);
  const brandNew = useReplay(brandRef, "is-new", brandSeq);

  /* Focus highlight that glides to the zone being edited (measured after render). */
  const measure = (zone) => {
    const card = cardRef.current;
    const target = zone && card.querySelector(`.card3d__front [data-zone="${zone}"]`);
    if (!target) return false;
    let x = 0, y = 0, n = target;
    while (n && !n.classList.contains("card3d__face")) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
    const pad = 6;
    Object.assign(focusRef.current.style, {
      transform: `translate(${x - pad}px, ${y - pad}px)`,
      width: target.offsetWidth + pad * 2 + "px",
      height: target.offsetHeight + pad * 2 + "px",
    });
    return true;
  };
  useLayoutEffect(() => {
    if (focus.tick) measure(focus.zone);
  }, [focus.tick]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Subtle pointer tilt + moving light. */
  useEffect(() => {
    const stage = stageRef.current, card = cardRef.current;
    if (!finePointer()) return;
    const move = (e) => {
      if (reducedMotion()) return;
      const r = stage.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty("--ry", (px * 14).toFixed(2) + "deg");
      card.style.setProperty("--rx", (-py * 10).toFixed(2) + "deg");
      card.style.setProperty("--mx", ((px + 0.5) * 100).toFixed(1) + "%");
      card.style.setProperty("--my", ((py + 0.5) * 100).toFixed(1) + "%");
    };
    const leave = () => {
      ["--rx", "--ry"].forEach((p) => card.style.setProperty(p, "0deg"));
      card.style.setProperty("--mx", "30%"); card.style.setProperty("--my", "20%");
    };
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerleave", leave);
    return () => { stage.removeEventListener("pointermove", move); stage.removeEventListener("pointerleave", leave); };
  }, [stageRef]);

  // Number with brand-specific grouping; newly typed digits animate in.
  const len = Math.max(brand?.id === "amex" ? 15 : 16, digits.length);
  const gaps = brand ? brand.gaps : DEFAULT_GAPS;
  const numberCells = [];
  for (let i = 0; i < len; i++) {
    if (i && gaps.includes(i)) numberCells.push(<i key={"g" + i} className="card3d__gap"></i>);
    const ch = digits[i];
    const isNew = ch && prevDigits[i] !== ch;
    numberCells.push(<span key={"d" + i} className={cx("card3d__d", ch && "is-on", isNew && "is-new")}>{ch || "•"}</span>);
  }

  let expiry = "";
  for (let i = 0; i < 4; i++) expiry += (expiryDigits[i] || "MMYY"[i]) + (i === 1 ? "/" : "");
  const holder = name.trim().toUpperCase();
  const brandId = brand ? brand.id : "";

  return (
    <div className={cx("card3d is-intro", flipped && "is-flipped", processing && "is-processing")} id="card3d" data-brand={brandId} aria-hidden="true" ref={cardRef}>
      <div className="card3d__inner">
        {/* Front */}
        <div className="card3d__face card3d__front">
          <span className="card3d__texture"></span>
          <span className="card3d__sheen"></span>
          <div className="card3d__top">
            <svg className="card3d__chip" viewBox="0 0 50 38">
              <defs><linearGradient id="chip-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff1c1" /><stop offset=".5" stopColor="#e2b75a" /><stop offset="1" stopColor="#b8892e" /></linearGradient></defs>
              <rect x="1" y="1" width="48" height="36" rx="7" fill="url(#chip-g)" />
              <path d="M1 13h14M1 25h14M35 13h14M35 25h14M15 1v36M35 1v36M15 19h20" stroke="#9a7224" strokeWidth="1.4" fill="none" opacity=".75" />
            </svg>
            <svg className="card3d__nfc"><use href="#i-contactless" /></svg>
            <span className={cx("card3d__brand", brandNew)} id="card3dBrand" ref={brandRef}>{BRAND_MARK[brandId]}</span>
          </div>
          <div className="card3d__number" data-zone="number" id="card3dNumber">{numberCells}</div>
          <div className="card3d__bottom">
            <div className="card3d__holder" data-zone="name">
              <small>Card Holder</small>
              <span id="card3dName" className={holder ? "is-on" : undefined}>{holder || "YOUR NAME"}</span>
            </div>
            <div className="card3d__exp" data-zone="expiry">
              <small>Expires</small>
              <span id="card3dExpiry" className={expiryDigits.length > 0 ? "is-on" : undefined}>{expiry}</span>
            </div>
          </div>
          <span className={cx("card3d__focus", focus.on && "is-on")} id="card3dFocus" ref={focusRef}></span>
        </div>
        {/* Back */}
        <div className="card3d__face card3d__back">
          <span className="card3d__texture"></span>
          <span className="card3d__stripe"></span>
          <div className="card3d__sig">
            <span className="card3d__sig-pattern"></span>
            <span className="card3d__cvv"><small>CVV</small><b id="card3dCvv">{cvvLen ? "•".repeat(cvvLen) : ""}</b></span>
          </div>
          <p className="card3d__fine">This card is issued for authorised use only. Purpose Gateway never stores your CVV.</p>
          <span className="card3d__brand card3d__brand--back" id="card3dBrandBack">{BRAND_MARK[brandId]}</span>
        </div>
      </div>
    </div>
  );
}
