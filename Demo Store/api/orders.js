// Admin: GET /api/orders (recent orders)  ·  POST /api/orders { action: "refund", payment_id, amount? }
// Protected by the x-admin-password header (STORE_ADMIN_PASSWORD).
import { gateway } from "./_lib/gateway.js";
import { fail, isAdmin, json, publicOrder } from "./_lib/http.js";

export async function GET(request) {
  if (!isAdmin(request)) return json({ error: "Wrong admin password." }, 401);
  try {
    const { data } = await gateway("/v1/payments?limit=50");
    const orders = (data ?? []).filter((p) => p.metadata?.store === "nokshi-bazaar").map((p) => ({
      ...publicOrder(p),
      customer_name: p.customer?.name ?? null,
      cart: p.metadata?.cart ?? "",
      failure: p.failure?.message ?? null,
    }));
    return json({ orders });
  } catch (e) {
    return fail(e);
  }
}

export async function POST(request) {
  if (!isAdmin(request)) return json({ error: "Wrong admin password." }, 401);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Invalid request." }, 400); }
  if (body?.action !== "refund" || !/^PGT-\d{1,18}$/.test(body?.payment_id || "")) return json({ error: "Invalid request." }, 400);
  try {
    const amount = body.amount === undefined || body.amount === "" ? undefined : Number(body.amount);
    const result = await gateway(`/v1/payments/${body.payment_id}/refunds`, {
      method: "POST", body: { amount, reason: "requested_by_customer", note: "Refunded from the Nokshi Bazaar admin page" },
    });
    return json({ refund: result.refund, order: publicOrder(result.payment) });
  } catch (e) {
    return fail(e);
  }
}
