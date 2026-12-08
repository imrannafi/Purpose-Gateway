// POST /api/checkout  { cart: [{ id, quantity }], customer: { name, email, phone, address } }
// Prices the cart on the server, creates a Purpose Gateway payment and returns
// the hosted checkout_url the browser should redirect to.
import { randomBytes } from "node:crypto";
import { priceCart, STORE_NAME } from "./_lib/catalog.js";
import { gateway } from "./_lib/gateway.js";
import { fail, json, siteOrigin } from "./_lib/http.js";

export async function POST(request) {
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }

  let priced;
  try { priced = priceCart(body?.cart); } catch (e) { return json({ error: e.message }, 422); }

  const c = body?.customer ?? {};
  const customer = {
    name: String(c.name ?? "").trim().slice(0, 120) || undefined,
    email: String(c.email ?? "").trim().slice(0, 254) || undefined,
    phone: String(c.phone ?? "").replace(/[\s-]/g, "").slice(0, 20) || undefined,
    address: String(c.address ?? "").trim().slice(0, 500) || undefined,
  };
  if (!customer.name) return json({ error: "Please enter your name." }, 422);
  if (!customer.phone) return json({ error: "Please enter your phone number." }, 422);
  if (!customer.address) return json({ error: "Please enter your delivery address." }, 422);

  const origin = siteOrigin(request);
  const orderId = `NB-${Date.now().toString(36).toUpperCase()}-${randomBytes(2).toString("hex").toUpperCase()}`;
  // Ask for webhooks only when they can be verified (PG_WEBHOOK_SECRET set) and
  // reached (the gateway only calls public https URLs, so not in local development).
  const webhookUrl = origin.startsWith("https://") && process.env.PG_WEBHOOK_SECRET ? `${origin}/api/webhook` : undefined;

  try {
    const result = await gateway("/v1/payments/create", {
      method: "POST",
      idempotencyKey: `order-${orderId}`,
      body: {
        amount: priced.total,
        currency: "BDT",
        order_id: orderId,
        description: `${STORE_NAME} order ${orderId}`,
        success_url: `${origin}/order/success`,
        cancel_url: `${origin}/order/cancel`,
        webhook_url: webhookUrl,
        customer,
        items: [
          ...priced.lines.map((l) => ({ name: l.name, quantity: l.quantity, unit_amount: l.unit_amount })),
          { name: "Delivery", quantity: 1, unit_amount: priced.delivery },
        ],
        metadata: { store: "nokshi-bazaar", cart: priced.lines.map((l) => `${l.id}x${l.quantity}`).join(",").slice(0, 500) },
        expires_in_minutes: 30,
      },
    });
    return json({ order_id: orderId, payment_id: result.payment_id, checkout_url: result.checkout_url });
  } catch (e) {
    return fail(e);
  }
}
