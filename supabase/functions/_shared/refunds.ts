// Refunds, shared by the merchant API and the merchant dashboard.
// The refund goes through the provider that took the payment (a demo adapter
// confirms demo payments) and is then recorded atomically by gw_apply_refund.
import { db, must } from "./db.ts";
import { HttpError } from "./http.ts";
import { loadTx, paymentJson, type TxRow } from "./payments.ts";
import { adapterFor } from "./providers.ts";
import { background, dispatchForTransaction } from "./webhooks.ts";

export const REFUND_REASONS = ["requested_by_customer", "duplicate", "fraudulent", "other"];

/** BDT amount (number or "500.50") → minor units. */
export function parseRefundAmount(v: unknown): number {
  if (typeof v === "string" && /^\d+(\.\d{1,2})?$/.test(v.trim())) v = Number(v);
  if (typeof v !== "number" || !Number.isFinite(v) || v <= 0) {
    throw new HttpError(422, "validation_error", "amount must be a positive number in BDT, e.g. 500 or 499.50.", { field: "amount" });
  }
  const minor = Math.round(v * 100);
  if (Math.abs(v * 100 - minor) > 1e-6) throw new HttpError(422, "validation_error", "amount can have at most 2 decimal places.", { field: "amount" });
  return minor;
}

export async function refundPayment(tx: TxRow, opts: { amountMinor?: number | null; reason?: unknown; note?: unknown; source: string }) {
  if (!["succeeded", "partially_refunded"].includes(tx.status)) {
    throw new HttpError(409, "payment_not_refundable", `Only succeeded payments can be refunded (status is "${tx.status}").`);
  }
  const provider = tx.provider_id
    ? must(await db().from("payment_providers").select("code, supports_refund").eq("id", tx.provider_id).maybeSingle(), "load provider")
    : null;
  const adapter = provider ? adapterFor(provider.code) : null;
  if (!provider || !provider.supports_refund || !adapter?.refund || !adapter.isConfigured(tx.environment)) {
    throw new HttpError(409, "refund_unavailable", "Refunds are not available for this payment's provider yet.");
  }

  const row = must(await db().from("transactions").select("refunded_minor, provider_reference").eq("id", tx.id).single(), "load payment") as
    { refunded_minor: number; provider_reference: string | null };
  const remaining = tx.amount_minor - row.refunded_minor;
  const amountMinor = opts.amountMinor ?? remaining;
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw new HttpError(422, "validation_error", "Refund amount must be positive.", { field: "amount" });
  }
  if (amountMinor > remaining) {
    throw new HttpError(422, "validation_error", `amount exceeds the refundable balance (${(remaining / 100).toFixed(2)} BDT).`, { field: "amount" });
  }
  const reason = opts.reason ?? "requested_by_customer";
  if (typeof reason !== "string" || !REFUND_REASONS.includes(reason)) {
    throw new HttpError(422, "validation_error", `reason must be one of: ${REFUND_REASONS.join(", ")}.`, { field: "reason" });
  }
  const note = typeof opts.note === "string" ? opts.note.trim().slice(0, 500) || null : null;

  const result = await adapter.refund({ environment: tx.environment, providerReference: row.provider_reference ?? "", amountMinor, reason });
  if (result.outcome !== "succeeded") {
    throw new HttpError(502, "refund_failed", "The provider did not confirm the refund. No refund was recorded.");
  }
  const res = await db().rpc("gw_apply_refund", {
    p_tx: tx.id, p_amount_minor: amountMinor, p_reason: reason, p_note: note,
    p_provider_reference: result.providerReference ?? null, p_source: opts.source,
  });
  if (res.error) {
    if (/refund_exceeds_payment|payment_not_refundable/.test(res.error.message)) {
      throw new HttpError(409, "payment_not_refundable", "This payment was refunded in the meantime. Retrieve it to see the current balance.");
    }
    must(res, "record refund");
  }
  background(dispatchForTransaction(tx.id));
  const updated = (await loadTx({ id: tx.id }))!;
  return { refund: res.data as Record<string, unknown>, payment: await paymentJson(updated) };
}
