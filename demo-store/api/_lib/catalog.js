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
  { id: "nakshi-cushion", name: "Nakshi Cushion Cover", price: 850, emoji: "🪡", tone: "#f0d7c8",
    blurb: "A cotton cushion cover finished with bright folk embroidery." },
  { id: "jamdani-stole", name: "Jamdani Cotton Stole", price: 1650, emoji: "🧣", tone: "#dce6ef",
    blurb: "A light, airy stole inspired by classic Jamdani weaving." },
  { id: "cotton-table-runner", name: "Handwoven Cotton Table Runner", price: 1200, emoji: "🧵", tone: "#e8d8c3",
    blurb: "A textured table runner woven from soft natural cotton." },
  { id: "block-print-kurta", name: "Block-print Cotton Kurta", price: 1850, emoji: "👘", tone: "#ead9c9",
    blurb: "An easy-fit cotton kurta with a traditional block print." },
  { id: "embroidered-pouch", name: "Embroidered Coin Pouch", price: 420, emoji: "👝", tone: "#efd5c6",
    blurb: "A compact fabric pouch with hand-finished embroidery." },
  { id: "palm-leaf-basket", name: "Palm-leaf Market Basket", price: 780, emoji: "🧺", tone: "#e8dfc7",
    blurb: "A useful, lightweight basket woven from natural palm leaf." },
  { id: "brass-earrings", name: "Handcrafted Brass Earrings", price: 550, emoji: "🪷", tone: "#f1dfb6",
    blurb: "Simple brass earrings shaped and finished by hand." },
  { id: "terracotta-planter", name: "Terracotta Planter", price: 620, emoji: "🪴", tone: "#efcfb9",
    blurb: "A small breathable clay planter for a favorite houseplant." },
  { id: "cane-serving-tray", name: "Cane Serving Tray", price: 1450, emoji: "🪵", tone: "#e8dfc7",
    blurb: "A sturdy woven cane tray for tea and everyday serving." },
  { id: "nakshi-wall-hanging", name: "Nakshi Embroidered Wall Hanging", price: 990, emoji: "🧶", tone: "#f0d7c8",
    blurb: "A decorative textile panel featuring a folk-inspired motif." },
  { id: "date-molasses", name: "Date Palm Jaggery", price: 520, emoji: "🍯", tone: "#e8d0a6",
    blurb: "Rich, traditional date palm jaggery from winter harvest." },
  { id: "turmeric-powder", name: "Stone-ground Turmeric", price: 260, emoji: "🫚", tone: "#f0dfb6",
    blurb: "Fragrant turmeric powder, ground in small batches." },
  { id: "mango-pickle", name: "Homestyle Mango Pickle", price: 340, emoji: "🥭", tone: "#f1d6a8",
    blurb: "A tangy mango pickle made with a traditional spice blend." },
  { id: "coconut-naru", name: "Coconut Naru", price: 300, emoji: "🥥", tone: "#eee4d1",
    blurb: "Sweet coconut bites made in the style of a Bengali home treat." },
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
