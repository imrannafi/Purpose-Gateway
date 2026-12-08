import { useEffect, useMemo, useRef, useState } from "react";
import { DELIVERY_FEE, PRODUCTS, productById } from "../../api/_lib/catalog.js";
import { api, taka } from "../lib.js";

const PRODUCT_CATEGORIES = {
  "kantha-throw": "Textiles",
  "jute-tote": "Accessories",
  "clay-tea-set": "Home & living",
  "cotton-scarf": "Textiles",
  "mustard-honey": "Pantry",
  "bamboo-lamp": "Home & living",
  "nakshi-cushion": "Textiles",
  "jamdani-stole": "Textiles",
  "cotton-table-runner": "Textiles",
  "block-print-kurta": "Textiles",
  "embroidered-pouch": "Accessories",
  "palm-leaf-basket": "Accessories",
  "brass-earrings": "Accessories",
  "terracotta-planter": "Home & living",
  "cane-serving-tray": "Home & living",
  "nakshi-wall-hanging": "Home & living",
  "date-molasses": "Pantry",
  "turmeric-powder": "Pantry",
  "mango-pickle": "Pantry",
  "coconut-naru": "Pantry",
};
const CATEGORIES = ["All pieces", "Textiles", "Home & living", "Accessories", "Pantry"];
const PRODUCT_IMAGES = {
  "kantha-throw": "/images/products/kantha-throw.jpg",
  "jute-tote": "/images/products/jute-tote.png",
  "clay-tea-set": "/images/products/terracotta-tea-set.avif",
  "cotton-scarf": "/images/products/cotton-scarf.jpg",
  "mustard-honey": "/images/product-honey.jpg",
  "bamboo-lamp": "/images/products/bamboo-lamp.avif",
  "nakshi-cushion": "/images/products/nakshi-cushion-cover.jpg",
  "jamdani-stole": "/images/products/jamdani-stole.avif",
  "cotton-table-runner": "/images/products/table-runner.jpg",
  "block-print-kurta": "/images/products/block-print-kurta.avif",
  "embroidered-pouch": "/images/products/coin-pouch.jpg",
  "palm-leaf-basket": "/images/products/palm-leaf-basket.webp",
  "brass-earrings": "/images/products/brass-earrings.avif",
  "terracotta-planter": "/images/products/terracotta-planter.jpg",
  "cane-serving-tray": "/images/products/cane-serving-tray.webp",
  "nakshi-wall-hanging": "/images/products/nakshi-wall-hanging.webp",
  "date-molasses": "/images/products/date-palm-jaggery.webp",
  "turmeric-powder": "/images/products/stone-ground-turmeric.jpg",
  "mango-pickle": "/images/products/mango-pickle.jpg",
  "coconut-naru": "/images/products/coconut-naru.webp",
};
const CATEGORY_TILES = [
  { name: "Textiles", image: "/images/product-scarf.jpg", note: "Woven with care" },
  { name: "Accessories", image: "/images/category-style.jpg", note: "Little everyday extras" },
  { name: "Home & living", image: "/images/product-kantha.jpg", note: "Make room for comfort" },
  { name: "Pantry", image: "/images/product-honey.jpg", note: "Good things from home" },
];
const PROMO_SLIDES = [
  { eyebrow: "The handmade edit", title: "Made slowly. Loved daily.", text: "Discover thoughtful pieces made with local craft, natural textures, and everyday purpose.", images: ["/images/products/nakshi-cushion-cover.jpg", "/images/products/jamdani-stole.avif", "/images/products/palm-leaf-basket.webp"], tone: "#efe3d2" },
  { eyebrow: "Crafted for your home", title: "Warm details. Quiet beauty.", text: "Bring handwoven textiles and natural materials into every everyday ritual.", images: ["/images/products/kantha-throw.jpg", "/images/products/table-runner.jpg", "/images/products/cane-serving-tray.webp"], tone: "#e7dac8" },
  { eyebrow: "Taste of tradition", title: "Small-batch flavors.", text: "Explore pantry favorites rooted in Bengali harvests and home traditions.", images: ["/images/products/date-palm-jaggery.webp", "/images/products/stone-ground-turmeric.jpg", "/images/products/mango-pickle.jpg"], tone: "#ead8b8" },
];
const PRODUCT_DETAILS = {
  "kantha-throw": { material: "Layered cotton", madeIn: "Rajshahi, Bangladesh", care: "Gentle hand wash; line dry." },
  "jute-tote": { material: "Natural jute", madeIn: "Faridpur, Bangladesh", care: "Spot clean with a damp cloth." },
  "clay-tea-set": { material: "Hand-shaped terracotta", madeIn: "Dhamrai, Bangladesh", care: "Hand wash; avoid sudden temperature changes." },
  "cotton-scarf": { material: "Handloom cotton", madeIn: "Tangail, Bangladesh", care: "Gentle hand wash; dry in shade." },
  "mustard-honey": { material: "Raw mustard flower honey · 500 g", madeIn: "Rangpur, Bangladesh", care: "Store in a cool, dry place." },
  "bamboo-lamp": { material: "Hand-split bamboo", madeIn: "Sylhet, Bangladesh", care: "Wipe clean with a dry cloth; bulb not included." },
  "nakshi-cushion": { material: "Cotton with hand embroidery", madeIn: "Jamalpur, Bangladesh", care: "Gentle hand wash; dry in shade." },
  "jamdani-stole": { material: "Handloom cotton", madeIn: "Narayanganj, Bangladesh", care: "Hand wash separately in cool water." },
  "cotton-table-runner": { material: "Natural cotton", madeIn: "Tangail, Bangladesh", care: "Machine wash on a gentle cycle." },
  "block-print-kurta": { material: "Printed cotton", madeIn: "Dhaka, Bangladesh", care: "Wash inside out with similar colors." },
  "embroidered-pouch": { material: "Cotton fabric with embroidery", madeIn: "Rajshahi, Bangladesh", care: "Spot clean with a damp cloth." },
  "palm-leaf-basket": { material: "Dried palm leaf", madeIn: "Khulna, Bangladesh", care: "Keep dry; wipe clean as needed." },
  "brass-earrings": { material: "Hand-finished brass", madeIn: "Dhaka, Bangladesh", care: "Keep dry and store in a soft pouch." },
  "terracotta-planter": { material: "Unglazed terracotta", madeIn: "Dhamrai, Bangladesh", care: "Rinse with water and air dry." },
  "cane-serving-tray": { material: "Natural cane", madeIn: "Sylhet, Bangladesh", care: "Wipe clean; do not soak in water." },
  "nakshi-wall-hanging": { material: "Embroidered cotton", madeIn: "Jamalpur, Bangladesh", care: "Dust gently; avoid direct sunlight." },
  "date-molasses": { material: "Date palm sap · 400 g", madeIn: "Jashore, Bangladesh", care: "Refrigerate after opening." },
  "turmeric-powder": { material: "Stone-ground turmeric · 100 g", madeIn: "Dinajpur, Bangladesh", care: "Store sealed in a cool, dry place." },
  "mango-pickle": { material: "Mango, mustard oil, and spices · 250 g", madeIn: "Rajshahi, Bangladesh", care: "Use a clean, dry spoon; refrigerate after opening." },
  "coconut-naru": { material: "Coconut and date palm jaggery · 200 g", madeIn: "Barishal, Bangladesh", care: "Store in an airtight container." },
};

export default function Shop({ cartApi, search, setSearch, cartOpen, setCartOpen, wishlistRequest, categoryRequest, t }) {
  const { cart, add, setQty } = cartApi;
  const [form, setForm] = useState({ name: "", email: "", phone: "", address: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [category, setCategory] = useState("All pieces");
  const [sort, setSort] = useState("featured");
  const [notice, setNotice] = useState("");
  const [wishlist, setWishlist] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("nb_wishlist") || "[]");
      return Array.isArray(saved) ? saved.filter((id) => PRODUCTS.some((product) => product.id === id)) : [];
    } catch {
      return [];
    }
  });
  const [showWishlist, setShowWishlist] = useState(false);
  const [quickView, setQuickView] = useState(null);
  const [promoSlide, setPromoSlide] = useState(0);
  const [promoPaused, setPromoPaused] = useState(false);
  const modalRef = useRef(null);
  const modalOpener = useRef(null);

  const lines = cart.map((l) => ({ ...l, product: productById(l.id) })).filter((l) => l.product);
  const subtotal = lines.reduce((s, l) => s + l.product.price * l.quantity, 0);
  const total = lines.length ? subtotal + DELIVERY_FEE : 0;
  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = PRODUCTS.filter((product) => {
      const matchesCategory = category === "All pieces" || PRODUCT_CATEGORIES[product.id] === category;
      const matchesSearch = !query || `${product.name} ${t(product.name)} ${product.blurb} ${t(product.blurb)} ${PRODUCT_CATEGORIES[product.id]} ${t(PRODUCT_CATEGORIES[product.id])}`.toLowerCase().includes(query);
      const matchesWishlist = !showWishlist || wishlist.includes(product.id);
      return matchesCategory && matchesSearch && matchesWishlist;
    });
    return filtered.sort((a, b) => {
      if (sort === "price-low") return a.price - b.price;
      if (sort === "price-high") return b.price - a.price;
      if (sort === "name") return a.name.localeCompare(b.name);
      return PRODUCTS.indexOf(a) - PRODUCTS.indexOf(b);
    });
  }, [category, search, showWishlist, sort, wishlist, t]);

  useEffect(() => {
    try {
      localStorage.setItem("nb_wishlist", JSON.stringify(wishlist));
    } catch {
      setNotice(t("Saved items could not be stored on this device."));
    }
  }, [wishlist]);

  useEffect(() => {
    if (!wishlistRequest) return;
    setShowWishlist(true);
    setCategory("All pieces");
    setSearch("");
    window.setTimeout(() => document.getElementById("shop")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  }, [wishlistRequest, setSearch]);

  useEffect(() => {
    if (!categoryRequest.nonce) return;
    setShowWishlist(false);
    setCategory(categoryRequest.category);
    setSearch("");
  }, [categoryRequest]);

  useEffect(() => {
    if (!quickView) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    modalRef.current?.focus();
    const onKeyDown = (event) => {
      if (event.key === "Escape") setQuickView(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
      modalOpener.current?.focus();
    };
  }, [quickView]);

  useEffect(() => {
    if (!cartOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") setCartOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [cartOpen, setCartOpen]);

  useEffect(() => {
    if (!notice) return undefined;
    const timeout = window.setTimeout(() => setNotice(""), 2400);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  useEffect(() => {
    if (promoPaused) return undefined;
    const timeout = window.setInterval(() => {
      setPromoSlide((current) => (current + 1) % PROMO_SLIDES.length);
    }, 5000);
    return () => window.clearInterval(timeout);
  }, [promoPaused]);

  const addToCart = (product) => {
    add(product.id);
    setNotice(`${t(product.name)} ${t("added to your bag")}`);
  };

  const toggleWishlist = (product) => {
    const saved = wishlist.includes(product.id);
    setWishlist((current) => saved ? current.filter((id) => id !== product.id) : [...current, product.id]);
    setNotice(`${t(product.name)} ${t(saved ? "removed from saved items" : "saved for later")}`);
  };

  const openQuickView = (product, event) => {
    modalOpener.current = event.currentTarget;
    setQuickView(product);
  };

  const recommendations = PRODUCTS
    .filter((product) => !cart.some((line) => line.id === product.id))
    .filter((product) => lines.length === 0 || !lines.some((line) => PRODUCT_CATEGORIES[line.id] === PRODUCT_CATEGORIES[product.id]))
    .slice(0, 2);

  const checkout = async (e) => {
    e.preventDefault();
    setError("");
    if (!form.name.trim()) { setError(t("Please enter your name.")); return; }
    if (!form.phone.trim()) { setError(t("Please enter your phone number.")); return; }
    if (!form.address.trim()) { setError(t("Please enter your delivery address.")); return; }
    if (!lines.length) { setError(t("Add at least one piece to your bag before checking out.")); return; }
    setBusy(true);
    try {
      const { checkout_url } = await api("/api/checkout", {
        method: "POST",
        body: { cart: lines.map((l) => ({ id: l.id, quantity: l.quantity })), customer: form },
      });
      window.location.assign(checkout_url);
    } catch (err) {
      setError(t(err.message));
      setBusy(false);
    }
  };

  return (
    <div className="storefront">
      <section
        className="shop-ad"
        aria-label={t("Handpicked promotion")}
        onMouseEnter={() => setPromoPaused(true)}
        onMouseLeave={() => setPromoPaused(false)}
        onFocus={() => setPromoPaused(true)}
        onBlur={() => setPromoPaused(false)}
      >
        <div className="shop-ad__viewport" aria-live="polite">
          <div className="shop-ad__track" style={{ transform: `translateX(-${promoSlide * 100}%)` }}>
            {PROMO_SLIDES.map((slide, index) => (
              <article className="shop-ad__slide" key={slide.title} style={{ "--ad-tone": slide.tone }} aria-hidden={promoSlide !== index}>
                <div className="shop-ad__copy">
                  <span className="eyebrow">{t(slide.eyebrow)}</span>
                  <h2>{t(slide.title)}</h2>
                  <p>{t(slide.text)}</p>
                  <button type="button" className="btn btn--hero" onClick={() => { setCategory(index === 2 ? "Pantry" : index === 1 ? "Home & living" : "All pieces"); setSearch(""); setShowWishlist(false); document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" }); }}>
                    {t("Explore the collection")} <span aria-hidden="true">↗</span>
                  </button>
                </div>
                <div className="shop-ad__assets" aria-hidden="true">
                  {slide.images.map((image, imageIndex) => (
                    <img key={image} className={`shop-ad__asset shop-ad__asset--${["one", "two", "three"][imageIndex]}`} src={image} alt="" loading={index === 0 ? "eager" : "lazy"} />
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
        <button type="button" className="shop-ad__nav shop-ad__nav--prev" aria-label={t("Previous promotion")} onClick={() => setPromoSlide((current) => (current - 1 + PROMO_SLIDES.length) % PROMO_SLIDES.length)}>‹</button>
        <button type="button" className="shop-ad__nav shop-ad__nav--next" aria-label={t("Next promotion")} onClick={() => setPromoSlide((current) => (current + 1) % PROMO_SLIDES.length)}>›</button>
        <div className="shop-ad__dots" role="tablist" aria-label={t("Promotions")}>
          {PROMO_SLIDES.map((slide, index) => (
            <button type="button" key={slide.title} className={promoSlide === index ? "shop-ad__dot shop-ad__dot--active" : "shop-ad__dot"} role="tab" aria-selected={promoSlide === index} aria-label={`${t("Promotion")} ${index + 1}`} onClick={() => setPromoSlide(index)} />
          ))}
        </div>
      </section>

      <section className="category-browse" aria-labelledby="category-title">
        <div className="section-heading section-heading--center">
          <span className="eyebrow">{t("A little bit of everything")}</span>
          <h2 id="category-title">{t("Browse by category")}</h2>
        </div>
        <div className="category-tiles">
          {CATEGORY_TILES.map((tile) => (
            <button type="button" className="category-tile" key={tile.name} onClick={() => { setCategory(tile.name); setShowWishlist(false); setSearch(""); document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" }); }}>
              <img src={tile.image} alt="" loading="lazy" />
              <span className="category-tile__shade" />
              <span className="category-tile__copy"><strong>{t(tile.name)}</strong><small>{t(tile.note)}</small></span>
              <span className="category-tile__arrow" aria-hidden="true">↗</span>
            </button>
          ))}
        </div>
      </section>

      <div className="shop-layout" id="shop">
        <section className="collection">
          <div className="collection__heading">
            <div>
              <span className="eyebrow">{t(showWishlist ? "Your saved pieces" : "Considered for you")}</span>
              <h2>{t(showWishlist ? "Your favorite products" : "Curated finds you’ll love")}</h2>
            </div>
            <span className="collection__count">{visibleProducts.length} {t(visibleProducts.length === 1 ? "piece" : "pieces")}</span>
          </div>

          <div className="shop-tools">
            <div className="category-list" role="group" aria-label={t("Filter by category")}>
              {CATEGORIES.map((item) => (
                <button
                  type="button"
                  key={item}
                  className={`category-chip${category === item ? " category-chip--active" : ""}`}
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                >
                  {t(item)}
                </button>
              ))}
            </div>
            <div className="shop-tools__controls">
              <label className="search-box">
                <span className="sr-only">{t("Search products")}</span>
                <span aria-hidden="true">⌕</span>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Search the shop")} />
                {search && <button type="button" aria-label={t("Clear search")} onClick={() => setSearch("")}>×</button>}
              </label>
              <label className="sort-control">
                <span className="sr-only">{t("Sort products")}</span>
                <select value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="featured">{t("Featured")}</option>
                  <option value="price-low">{t("Price: low to high")}</option>
                  <option value="price-high">{t("Price: high to low")}</option>
                  <option value="name">{t("Name: A to Z")}</option>
                </select>
              </label>
            </div>
          </div>

          {visibleProducts.length ? (
            <div className="product-grid">
              {visibleProducts.map((product, index) => (
                <article className="product-card" key={product.id}>
                  <div className={`product-card__visual product-card__visual--${index % 6}`} style={{ "--product-tone": product.tone }}>
                    <span className="product-card__category">{t(PRODUCT_CATEGORIES[product.id])}</span>
                    {PRODUCT_IMAGES[product.id]
                      ? <img className="product-card__image" src={PRODUCT_IMAGES[product.id]} alt="" loading="lazy" />
                      : <span className="product-card__emoji" aria-hidden="true">{product.emoji}</span>}
                    <button type="button" className="product-card__favorite" aria-label={`${t(wishlist.includes(product.id) ? "Remove" : "Save")} ${t(product.name)} ${t(wishlist.includes(product.id) ? "from" : "to")} ${t("saved items")}`} aria-pressed={wishlist.includes(product.id)} onClick={() => toggleWishlist(product)}>
                      {wishlist.includes(product.id) ? "♥" : "♡"}
                    </button>
                    <button type="button" className="product-card__quick" onClick={(event) => openQuickView(product, event)}>{t("Quick view")}</button>
                  </div>
                  <div className="product-card__body">
                    <div className="product-card__title-row">
                      <h3>{t(product.name)}</h3>
                      <strong>{taka(product.price)}</strong>
                    </div>
                    <p>{t(product.blurb)}</p>
                    <button type="button" className="add-button" onClick={() => addToCart(product)}>
                      {t("Add to bag")} <span aria-hidden="true">+</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-results">
              <span aria-hidden="true">{showWishlist ? "♡" : "⌕"}</span>
              <h3>{t(showWishlist ? "No favorite products yet" : "No pieces found")}</h3>
              <p>{t(showWishlist ? "Tap the heart on any product to add it to your favorites." : "Try a different search or browse all of our handmade finds.")}</p>
              <button type="button" className="text-button" onClick={() => { setSearch(""); setCategory("All pieces"); setShowWishlist(false); }}>{t("Show all pieces")}</button>
            </div>
          )}
        </section>

        {cartOpen &&         <button type="button" className="cart-drawer-backdrop" aria-label={t("Close shopping bag")} onClick={() => setCartOpen(false)} />}
        <aside className={`cart cart-drawer${cartOpen ? " cart--open" : ""}`} id="cart" aria-label={t("Shopping bag")} role={cartOpen ? "dialog" : undefined} aria-modal={cartOpen || undefined} aria-hidden={!cartOpen}>
          <div className="cart__heading">
            <div>
              <span className="eyebrow">{t("Your selection")}</span>
              <h2>{t("Your bag")} <span>({lines.reduce((count, line) => count + line.quantity, 0)})</span></h2>
            </div>
            <div className="cart__heading-actions">
              {lines.length > 0 && <button type="button" className="text-button" onClick={cartApi.clear}>{t("Clear")}</button>}
              <button type="button" className="cart__close" aria-label={t("Close shopping bag")} onClick={() => setCartOpen(false)}>×</button>
            </div>
          </div>
          {lines.length === 0 ? (
            <div className="cart-empty">
              <span className="cart-empty__icon" aria-hidden="true">♡</span>
              <p>{t("Your bag is taking a little break.")}</p>
              <span>{t("Find something lovely to bring home.")}</span>
              <a href="#shop" onClick={() => setCartOpen(false)}>{t("Browse the collection")} <span aria-hidden="true">↗</span></a>
            </div>
          ) : (
            <>
              <ul className="cart__lines">
                {lines.map((line) => (
                  <li key={line.id}>
                    <span className="cart__emoji" style={{ background: line.product.tone }} aria-hidden="true">{line.product.emoji}</span>
                    <span className="cart__name">{t(line.product.name)}<small>{taka(line.product.price)} {t("each")}</small></span>
                    <div className="cart-line__actions">
                      <span className="qty">
                        <button type="button" aria-label={`${t("Fewer")} ${t(line.product.name)}`} onClick={() => setQty(line.id, line.quantity - 1)}>−</button>
                        <span aria-label={`${t("Quantity")} ${line.quantity}`}>{line.quantity}</span>
                        <button type="button" aria-label={`${t("More")} ${t(line.product.name)}`} disabled={line.quantity >= 20} onClick={() => setQty(line.id, line.quantity + 1)}>+</button>
                      </span>
                      <strong>{taka(line.product.price * line.quantity)}</strong>
                    </div>
                  </li>
                ))}
              </ul>
              {recommendations.length > 0 && (
                <section className="recommendations" aria-label={t("You might also like")}>
                  <h3>{t("A little something extra")}</h3>
                  {recommendations.map((product) => (
                    <div className="recommendation" key={product.id}>
                      <span className="recommendation__emoji" style={{ background: product.tone }} aria-hidden="true">{product.emoji}</span>
                      <span className="recommendation__name">{t(product.name)}<small>{taka(product.price)}</small></span>
                      <button type="button" aria-label={`${t("Add")} ${t(product.name)} ${t("to bag")}`} onClick={() => addToCart(product)}>+</button>
                    </div>
                  ))}
                </section>
              )}
              <dl className="totals">
                <div><dt>{t("Subtotal")}</dt><dd>{taka(subtotal)}</dd></div>
                <div><dt>{t("Delivery")}</dt><dd>{taka(DELIVERY_FEE)}</dd></div>
                <div className="totals__grand"><dt>{t("Total")}</dt><dd>{taka(total)}</dd></div>
              </dl>
              <form className="checkout" onSubmit={checkout} noValidate>
                <p className="checkout__title">{t("Where should we send your order?")}</p>
                <label>{t("Full name")} <span className="muted">({t("required")})</span>
                  <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" required />
                </label>
                <label>{t("Email")} <span className="muted">({t("optional")})</span>
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} autoComplete="email" />
                </label>
                <label>{t("Phone")} <span className="muted">({t("required")})</span>
                  <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} autoComplete="tel" placeholder="01XXXXXXXXX" required />
                </label>
                <label>{t("Delivery address")} <span className="muted">({t("required")})</span>
                  <input type="text" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} autoComplete="street-address" placeholder={t("House, road, area, city")} required />
                </label>
                {error && <p className="error" role="alert">{error}</p>}
                <button type="submit" className="btn btn--pay" disabled={busy}>
                  {busy ? t("Connecting to Purpose Gateway…") : <>{t("Continue to secure checkout")} <span aria-hidden="true">→</span></>}
                </button>
                <p className="secure"><span aria-hidden="true">⌑</span> {t("Secure checkout · Test mode, no real money moves")}</p>
              </form>
            </>
          )}
        </aside>
      </div>
      <section className="story-banner" id="story" aria-labelledby="story-banner-title">
        <img src="/images/product-kantha.jpg" alt="" loading="lazy" />
        <div className="story-banner__shade" />
        <div className="story-banner__copy">
          <span className="eyebrow">{t("Make space for the good stuff")}</span>
          <h2 id="story-banner-title">{t("Small details.")}<br />{t("A softer everyday.")}</h2>
          <p>{t("Discover thoughtful finds for the corners, rituals, and moments that make a place feel like yours.")}</p>
          <button type="button" className="btn btn--hero" onClick={() => { setCategory("Home & living"); setSearch(""); document.getElementById("shop")?.scrollIntoView({ behavior: "smooth" }); }}>{t("Explore home & living")} <span aria-hidden="true">↗</span></button>
        </div>
      </section>
      <div className="trust-row" aria-label={t("Why shop Nokshi Bazaar")}>
        <span><b aria-hidden="true">✳</b> {t("Thoughtful finds, chosen with care")}</span>
        <span><b aria-hidden="true">⌁</b> {t("Secure mobile payments")}</span>
        <span><b aria-hidden="true">♡</b> {t("A little something for every day")}</span>
      </div>
      <div className="toast" role="status" aria-live="polite" aria-atomic="true">{notice}</div>
      {quickView && (
        <div className="quick-view-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setQuickView(null); }}>
          <section className="quick-view" role="dialog" aria-modal="true" aria-labelledby="quick-view-title" tabIndex={-1} ref={modalRef}>
            <button type="button" className="quick-view__close" aria-label={t("Close product details")} onClick={() => setQuickView(null)}>×</button>
            <div className="quick-view__visual" style={{ "--product-tone": quickView.tone }}>
              {PRODUCT_IMAGES[quickView.id]
                ? <img className="quick-view__image" src={PRODUCT_IMAGES[quickView.id]} alt={t(quickView.name)} />
                : <span aria-hidden="true">{quickView.emoji}</span>}
              <small>{t(PRODUCT_CATEGORIES[quickView.id])}</small>
            </div>
            <div className="quick-view__content">
              <span className="eyebrow">{t("A closer look")}</span>
              <h2 id="quick-view-title">{t(quickView.name)}</h2>
              <strong className="quick-view__price">{taka(quickView.price)}</strong>
              <p>{t(quickView.blurb)}</p>
              <dl className="product-details">
                <div><dt>{t("Material")}</dt><dd>{t(PRODUCT_DETAILS[quickView.id].material)}</dd></div>
                <div><dt>{t("Made in")}</dt><dd>{t(PRODUCT_DETAILS[quickView.id].madeIn)}</dd></div>
                <div><dt>{t("Care")}</dt><dd>{t(PRODUCT_DETAILS[quickView.id].care)}</dd></div>
              </dl>
              <div className="quick-view__actions">
                <button type="button" className="btn btn--pay" onClick={() => { addToCart(quickView); setQuickView(null); }}>{t("Add to bag")} · {taka(quickView.price)}</button>
                <button type="button" className="quick-view__save" aria-pressed={wishlist.includes(quickView.id)} onClick={() => toggleWishlist(quickView)}>
                  {wishlist.includes(quickView.id) ? `♥ ${t("Saved")}` : `♡ ${t("Save for later")}`}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
