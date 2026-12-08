import { useCallback, useEffect, useState } from "react";
import { STORE_NAME } from "../api/_lib/catalog.js";
import { useCart, usePath } from "./lib.js";
import Shop from "./pages/Shop.jsx";
import OrderResult from "./pages/OrderResult.jsx";
import Admin from "./pages/Admin.jsx";
import Account from "./pages/Account.jsx";
import HelpSupport from "./pages/HelpSupport.jsx";
import { translate } from "./i18n.js";

export default function App() {
  const [path, navigate] = usePath();
  const cartApi = useCart();
  const [search, setSearch] = useState("");
  const [searchSubmitted, setSearchSubmitted] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [wishlistRequest, setWishlistRequest] = useState(0);
  const [categoryRequest, setCategoryRequest] = useState({ category: "All pieces", nonce: 0 });
  const [language, setLanguage] = useState("en");
  const [menuOpen, setMenuOpen] = useState(false);
  const t = useCallback((text) => translate(text, language), [language]);
  const count = cartApi.cart.reduce((s, l) => s + l.quantity, 0);
  const link = (to) => (e) => { e.preventDefault(); navigate(to); };

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const closeMenu = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const closeMenuOutside = (event) => {
      if (!(event.target instanceof Element) || !event.target.closest(".header-menu")) setMenuOpen(false);
    };
    document.addEventListener("keydown", closeMenu);
    document.addEventListener("mousedown", closeMenuOutside);
    return () => {
      document.removeEventListener("keydown", closeMenu);
      document.removeEventListener("mousedown", closeMenuOutside);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!searchSubmitted || path !== "/") return;
    document.getElementById("shop")?.scrollIntoView({ behavior: "smooth", block: "start" });
    setSearchSubmitted(false);
  }, [path, searchSubmitted]);

  const submitSearch = (event) => {
    event.preventDefault();
    setSearchSubmitted(true);
    if (path !== "/") navigate("/");
  };
  const homeSectionLink = (section) => (event) => {
    if (path !== "/") {
      event.preventDefault();
      navigate("/");
      window.setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
    }
  };
  const openWishlist = () => {
    setWishlistRequest((request) => request + 1);
    if (path !== "/") navigate("/");
  };
  const openCategory = (category) => (event) => {
    event.preventDefault();
    setMenuOpen(false);
    setCategoryRequest((request) => ({ category, nonce: request.nonce + 1 }));
    if (path !== "/") navigate("/");
    window.setTimeout(() => document.getElementById("shop")?.scrollIntoView({ behavior: "smooth", block: "start" }), path !== "/" ? 80 : 0);
  };
  const openCart = () => {
    setCartOpen(true);
    if (path !== "/") navigate("/");
  };

  let page;
  if (path === "/order/success") page = <OrderResult kind="success" cartApi={cartApi} navigate={navigate} t={t} />;
  else if (path === "/order/cancel") page = <OrderResult kind="cancel" navigate={navigate} t={t} />;
  else if (path === "/admin") page = <Admin />;
  else if (path === "/account") page = <Account navigate={navigate} t={t} />;
  else if (path === "/help") page = <HelpSupport t={t} />;
  else page = <Shop cartApi={cartApi} search={search} setSearch={setSearch} cartOpen={cartOpen} setCartOpen={setCartOpen} wishlistRequest={wishlistRequest} categoryRequest={categoryRequest} t={t} />;

  return (
    <>
      <div className="demo-banner">
        {t("Demo store for the Purpose Gateway university project · test mode, no real money moves")}
      </div>
      <header className="header">
        <div className="header__top">
          <a href="/" className="brand" onClick={link("/")}>
            <span className="brand__mark" aria-hidden="true">ন</span>
            <span>{STORE_NAME}<small>{t("Handmade in Bangladesh")}</small></span>
          </a>
          <form className="header-search" role="search" onSubmit={submitSearch}>
            <label className="sr-only" htmlFor="header-product-search">{t("Search products")}</label>
            <span className="header-search__icon" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none"><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.2 4.2" /></svg>
            </span>
            <input id="header-product-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("Search handmade pieces...")} />
            {search && <button className="header-search__clear" type="button" aria-label="Clear search" onClick={() => setSearch("")}>×</button>}
            <button className="header-search__submit" type="submit">{t("Search")}</button>
          </form>
          <div className="header__actions">
            <a className="header-icon-button" href="/account" aria-label={t("Account / Profile")} title={t("Account / Profile")} onClick={link("/account")}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.7-3.3 3.2-5 7-5s6.3 1.7 7 5" /></svg>
            </a>
            <button type="button" className="cart-link" aria-label={`${t("Open shopping bag")}, ${count}`} aria-expanded={cartOpen} onClick={openCart}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 4h2l2.2 11.1a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.5L22 8H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>
              <span className="cart-link__count">{count}</span>
            </button>
            <button type="button" className="header-icon-button" aria-label={t("Liked products")} title={t("Liked products")} onClick={openWishlist}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20.8 8.7c0 5.2-8.8 10.1-8.8 10.1S3.2 13.9 3.2 8.7A4.2 4.2 0 0 1 11 6.5l1 1.1 1-1.1a4.2 4.2 0 0 1 7.8 2.2Z" /></svg>
            </button>
            <button type="button" className="header-icon-button" aria-label={t(language === "en" ? "Switch language to Bengali" : "Switch language to English")} title={t(language === "en" ? "Switch language to Bengali" : "Switch language to English")} onClick={() => setLanguage((current) => current === "en" ? "bn" : "en")}>
              <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M3.5 9h17M3.5 15h17M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>
            </button>
            <div className="header-menu">
              <button type="button" className={`header-menu__button${menuOpen ? " header-menu__button--open" : ""}`} aria-label={t("Open menu")} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
                <span aria-hidden="true" />
                <span aria-hidden="true" />
                <span aria-hidden="true" />
              </button>
              {menuOpen && (
                <nav className="header-menu__dropdown" aria-label={t("Main navigation")}>
                  <a
                    href="/#shop"
                    onClick={(event) => {
                      event.preventDefault();
                      setMenuOpen(false);
                      if (path !== "/") navigate("/");
                      window.setTimeout(() => document.getElementById("shop")?.scrollIntoView({ behavior: "smooth", block: "start" }), path !== "/" ? 80 : 0);
                    }}
                  >
                    {t("Shop")}
                  </a>
                  <a
                    href="/#story"
                    onClick={(event) => {
                      event.preventDefault();
                      setMenuOpen(false);
                      if (path !== "/") navigate("/");
                      window.setTimeout(() => document.getElementById("story")?.scrollIntoView({ behavior: "smooth", block: "start" }), path !== "/" ? 80 : 0);
                    }}
                  >
                    {t("Our story")}
                  </a>
                  <a
                    href="/help"
                    onClick={(event) => {
                      event.preventDefault();
                      setMenuOpen(false);
                      navigate("/help");
                    }}
                  >
                    {t("Help & Support")}
                  </a>
                  <div className="header-menu__categories">
                    <span>{t("Categories")}</span>
                    {["All pieces", "Textiles", "Home & living", "Accessories", "Pantry"].map((category) => (
                      <a key={category} href="/#shop" onClick={openCategory(category)}>
                        {t(category)}
                      </a>
                    ))}
                  </div>
                </nav>
              )}
            </div>
          </div>
        </div>
      </header>
      <main className="main">{page}</main>
      <footer className="footer">
        <div className="footer__inner">
          <div className="footer__brand">
            <a href="/" className="brand" onClick={link("/")}>
              <span className="brand__mark" aria-hidden="true">ন</span>
              <span>{STORE_NAME}<small>{t("Handmade in Bangladesh")}</small></span>
            </a>
            <p>{t("Thoughtful handmade pieces for everyday life, rooted in the craft and traditions of Bangladesh.")}</p>
          </div>
          <div className="footer__column">
            <h2>{t("Shop")}</h2>
            {["All pieces", "Textiles", "Home & living", "Accessories", "Pantry"].map((category) => (
              <a key={category} href="/#shop" onClick={openCategory(category)}>{t(category)}</a>
            ))}
          </div>
          <div className="footer__column">
            <h2>{t("Explore")}</h2>
            <a href="/#shop" onClick={(event) => { event.preventDefault(); if (path !== "/") navigate("/"); window.setTimeout(() => document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" }), path !== "/" ? 80 : 0); }}>{t("Curated finds")}</a>
            <a href="/#story" onClick={(event) => { event.preventDefault(); if (path !== "/") navigate("/"); window.setTimeout(() => document.getElementById("story")?.scrollIntoView({ behavior: "smooth" }), path !== "/" ? 80 : 0); }}>{t("Our story")}</a>
            <a href="/help" onClick={link("/help")}>{t("Help & Support")}</a>
            <a href="/account" onClick={link("/account")}>{t("Account / Profile")}</a>
          </div>
          <div className="footer__column">
            <h2>{t("Contact")}</h2>
            <span>Dhaka, Bangladesh</span>
            <a href="mailto:hello@nokshibazaar.com">hello@nokshibazaar.com</a>
            <a href="/help" onClick={link("/help")}>{t("Customer service")}</a>
          </div>
        </div>
        <div className="footer__bottom">
          <span>{t("Nokshi Bazaar is a fictional shop. Payments are processed by Purpose Gateway in test mode.")}</span>
          <a href="/admin" onClick={link("/admin")}>{t("Store admin")}</a>
        </div>
      </footer>
    </>
  );
}
