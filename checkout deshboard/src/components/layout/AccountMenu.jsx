import { useEffect, useRef, useState } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";

export default function AccountMenu() {
  const { user } = useCheckout();
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e) => { if (!menuRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") { setOpen(false); btnRef.current.focus(); } };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="account">
      <button
        ref={btnRef}
        className="account__btn"
        type="button"
        aria-haspopup="menu"
        aria-expanded={String(open)}
        id="accountBtn"
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
      >
        <span className="account__avatar"><svg><use href="#i-user" /></svg></span>
        <svg className="account__chev"><use href="#i-chevron-down" /></svg>
      </button>
      <div className="account__menu" role="menu" id="accountMenu" ref={menuRef} hidden={!open}>
        <div className="account__info">
          <strong>{user?.full_name || "Guest"}</strong>
          <span>{user?.email || "guest@example.com"}</span>
        </div>
        <a href="#" role="menuitem">My Orders</a>
        <a href="#" role="menuitem">Saved Cards</a>
        <a href="#" role="menuitem">Help Center</a>
        <a href="#" role="menuitem" className="danger">Sign out</a>
      </div>
    </div>
  );
}
