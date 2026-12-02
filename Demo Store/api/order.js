// GET /api/order?id=PGT-…  — order status, confirmed with the gateway server-to-server.
// The ?status= on the success_url is informational only; this is the source of truth.
import { gateway } from "./_lib/gateway.js";
import { fail, json, publicOrder } from "./_lib/http.js";

export async function GET(request) {
  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^PGT-\d{1,18}$/.test(id)) return json({ error: "Unknown order." }, 404);
  try {
    const { payment } = await gateway(`/v1/payments/${id}`);
    if (payment?.metadata?.store !== "nokshi-bazaar") return json({ error: "Unknown order." }, 404);
    return json({ order: publicOrder(payment) });
  } catch (e) {
    return fail(e);
  }
}
