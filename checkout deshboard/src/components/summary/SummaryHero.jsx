import { useEffect, useRef } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";
import { finePointer, reducedMotion } from "../../lib/motion.js";
import Bag3D from "./Bag3D.jsx";

export default function SummaryHero() {
  const { celebrate } = useCheckout();
  const heroRef = useRef(null);
  const bagRef = useRef(null);

  // Floating bag follows the pointer slightly (3D parallax).
  useEffect(() => {
    const hero = heroRef.current, bag = bagRef.current;
    if (!finePointer()) return;
    const move = (e) => {
      if (reducedMotion()) return;
      const r = hero.getBoundingClientRect();
      bag.style.setProperty("--bx", (((e.clientX - r.left) / r.width - 0.5) * 24).toFixed(1) + "deg");
      bag.style.setProperty("--by", (-((e.clientY - r.top) / r.height - 0.5) * 16).toFixed(1) + "deg");
    };
    const leave = () => { bag.style.setProperty("--bx", "0deg"); bag.style.setProperty("--by", "0deg"); };
    hero.addEventListener("pointermove", move);
    hero.addEventListener("pointerleave", leave);
    return () => { hero.removeEventListener("pointermove", move); hero.removeEventListener("pointerleave", leave); };
  }, []);

  return (
    <div className="summary__hero" id="summaryHero" ref={heroRef}>
      <svg className="summary__hero-wave" viewBox="0 0 500 90" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 60C90 20 180 95 290 70 380 48 440 20 500 30V90H0Z" fill="rgba(255,255,255,.22)" />
        <path d="M0 75C110 40 200 100 310 82 400 66 450 50 500 55V90H0Z" fill="#f5f8ff" />
      </svg>
      <div className="summary__hero-content">
        <svg className="summary__cart" aria-hidden="true"><use href="#i-cart" /></svg>
        <div>
          <h1 id="summaryTitle">Order Summary</h1>
          <p>Complete your payment securely</p>
        </div>
      </div>
      <Bag3D ref={bagRef} celebrate={celebrate} />
    </div>
  );
}
