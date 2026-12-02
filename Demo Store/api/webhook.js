// POST /api/webhook — Purpose Gateway sends signed events here.
// The signature is checked against the raw body before anything is trusted.
// This demo store keeps no database: it logs each verified event (see the
// Vercel function logs) and always re-reads the order from the gateway API.
// A real store would mark the order paid / refunded in its own database here,
// keyed by event.id so retried deliveries are processed only once.
import { verifySignature } from "./_lib/webhook.js";

export async function POST(request) {
  const raw = await request.text();
  const check = verifySignature(raw, request.headers.get("pg-signature"), process.env.PG_WEBHOOK_SECRET);
  if (!check.ok) {
    console.warn("webhook rejected:", check.reason);
    return new Response("invalid signature", { status: 400 });
  }

  let event;
  try { event = JSON.parse(raw); } catch { return new Response("invalid json", { status: 400 }); }
  const p = event?.data?.payment ?? {};

  switch (event.type) {
    case "payment.succeeded":
      console.log(`[webhook] order ${p.order_id} PAID via ${p.provider} (${p.provider_reference}), ${p.amount} ${p.currency}`);
      break;
    case "refund.succeeded":
      console.log(`[webhook] order ${p.order_id} refunded, total refunded ${p.refunded_amount} ${p.currency}`);
      break;
    case "payment.attempt_failed":
      console.log(`[webhook] order ${p.order_id} attempt failed: ${p.failure?.message ?? "unknown"}`);
      break;
    default:
      console.log(`[webhook] ${event.type} for order ${p.order_id ?? "-"}`);
  }
  return Response.json({ received: true, id: event.id });
}
