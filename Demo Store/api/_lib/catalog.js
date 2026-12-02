// Product catalog. Shared by the storefront (display) and the server (pricing):
// the server always recomputes the total from these prices and never trusts
// amounts sent from the browser.
export const STORE_NAME = "Nokshi Bazaar";
export const DELIVERY_FEE = 60; // BDT, flat

export const PRODUCTS = [
  { id: "kantha-throw", name: "Hand-stitched Kantha Throw", price: 2450, emoji: "🧶", tone: "#f4d6c6",
    blurb: "Layered cotton throw with running-stitch patterns." },
  { id: "jute-tote", name: "Natural Jute Tote", price: 650, emoji: "👜", tone: "#efe2c4",
    blurb: "Sturdy everyday tote woven from golden jute." },
  { id: "clay-tea-set", name: "Terracotta Tea Set", price: 1800, emoji: "🫖", tone: "#f2cdb8",
    blurb: "Teapot and four cups, glazed inside." },
  { id: "cotton-scarf", name: "Handloom Cotton Scarf", price: 950, emoji: "🧣", tone: "#d9e4f5",
    blurb: "Soft, breathable handloom weave." },
  { id: "mustard-honey", name: "Mustard Flower Honey", price: 480, emoji: "🍯", tone: "#f8e7b0",
    blurb: "500 g of raw winter honey." },
  { id: "bamboo-lamp", name: "Bamboo Table Lamp", price: 3200, emoji: "🪔", tone: "#dfe9d3",
    blurb: "Warm light through a hand-split bamboo shade." },
];

export const productById = (id) => PRODUCTS.find((p) => p.id === id) ?? null;

/** Price a cart from the catalog: [{ id, quantity }] → lines + totals (BDT). */
export function priceCart(cart) {
  if (!Array.isArray(cart) || cart.length === 0 || cart.length > 20) throw new Error("Your cart is empty.");
  const lines = [];
  for (const item of cart) {
    const product = productById(item?.id);
    const quantity = Number(item?.quantity);
    if (!product) throw new Error("A product in your cart is no longer available.");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) throw new Error("Quantities must be between 1 and 20.");
    lines.push({ id: product.id, name: product.name, quantity, unit_amount: product.price, total: product.price * quantity });
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  return { lines, subtotal, delivery: DELIVERY_FEE, total: subtotal + DELIVERY_FEE };
}
