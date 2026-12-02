// Payment operations shared by the merchant API, the dashboard function and the checkout.
import { db, must } from "./db.ts";
import { randomBase62, sha256Hex } from "./crypto.ts";
import { env, HttpError } from "./http.ts";
import { adapterFor, type Environment } from "./providers.ts";
import { canonicalCreate, type CreatePaymentInput } from "./validate.ts";
import { background, dispatchForTransaction } from "./webhooks.ts";

export const OPEN_STATUSES = ["initiated", "pending", "requires_action"];

export function checkoutUrl(token: string): string {
  return `${env("CHECKOUT_BASE_URL").replace(/\/+$/, "")}/checkout/${token}`;
}

export interface TxRow {
  id: string; public_id: string; merchant_id: string; environment: Environment; status: string;
  amount_minor: number; currency: string; checkout_session_id: string | null; provider_id: number | null;
  checkout_sessions: { public_token: string; expires_at: string; status: string; success_url: string | null; cancel_url: string | null } | null;
}
const TX_SELECT = "id, public_id, merchant_id, environment, status, amount_minor, currency, checkout_session_id, provider_id, " +
  "checkout_sessions(public_token, expires_at, status, success_url, cancel_url)";

/** Public JSON for a payment, with checkout_url while it can still be paid. */
export async function paymentJson(tx: TxRow): Promise<Record<string, unknown>> {
  const json = must(await db().rpc("gw_payment_json", { p_tx: tx.id }), "load payment") as Record<string, unknown>;
  const open = OPEN_STATUSES.includes(tx.status) && tx.checkout_sessions?.status === "open";
  return { ...json, checkout_url: open && tx.checkout_sessions ? checkoutUrl(tx.checkout_sessions.public_token) : null };
}

/** Expire open payments whose checkout session has lapsed. Returns the fresh row. */
export async function expireIfDue(tx: TxRow): Promise<TxRow> {
  const s = tx.checkout_sessions;
  if (OPEN_STATUSES.includes(tx.status) && s && new Date(s.expires_at) <= new Date()) {
    must(await db().rpc("gw_cancel_payment", { p_tx: tx.id, p_reason: "expired", p_source: "system" }), "expire payment");
    background(dispatchForTransaction(tx.id));
    return await loadTx({ id: tx.id }) as TxRow;
  }
  return tx;
}

export async function loadTx(by: { id?: string; publicId?: string; merchantId?: string; environment?: Environment }): Promise<TxRow | null> {
  let q = db().from("transactions").select(TX_SELECT);
  if (by.id) q = q.eq("id", by.id);
  if (by.publicId) q = q.eq("public_id", by.publicId);
  if (by.merchantId) q = q.eq("merchant_id", by.merchantId);
  if (by.environment) q = q.eq("environment", by.environment);
  return must(await q.maybeSingle(), "load payment") as TxRow | null;
}

/** A merchant's payment by public id, scoped to the key's environment. */
export async function getMerchantPayment(merchantId: string, environment: Environment, publicId: string): Promise<TxRow> {
  if (!/^PGT-\d{1,18}$/.test(publicId)) throw new HttpError(404, "payment_not_found", "No payment with that id.");
  const tx = await loadTx({ publicId, merchantId, environment });
  if (!tx) throw new HttpError(404, "payment_not_found", "No payment with that id.");
  return await expireIfDue(tx);
}

export async function createPayment(args: {
  merchantId: string; environment: Environment; apiKeyId: string | null; idempotencyKey: string | null;
  input: CreatePaymentInput; source: "api" | "dashboard";
}): Promise<{ status: number; body: Record<string, unknown> }> {
  const { merchantId, environment, apiKeyId, idempotencyKey, input, source } = args;
  if (idempotencyKey !== null && !/^[A-Za-z0-9._:\-]{8,128}$/.test(idempotencyKey)) {
    throw new HttpError(422, "validation_error", "Idempotency-Key must be 8–128 characters (letters, digits, . _ : -).", { field: "Idempotency-Key" });
  }
  const requestHash = await sha256Hex(canonicalCreate(input));
  const res = await db().rpc("gw_create_payment", {
    p_merchant: merchantId, p_env: environment, p_api_key: apiKeyId,
    p_idempotency_key: idempotencyKey, p_request_hash: requestHash,
    p_amount_minor: input.amountMinor, p_currency: input.currency, p_order_ref: input.orderRef,
    p_description: input.description, p_success_url: input.successUrl, p_cancel_url: input.cancelUrl,
    p_webhook_url: input.webhookUrl, p_customer: input.customer, p_metadata: input.metadata,
    p_items: input.items, p_expires_minutes: input.expiresMinutes,
    p_checkout_token: `cs_${environment}_${randomBase62(32)}`, p_source: source,
  });
  if (res.error) {
    if (/idempotency_conflict/.test(res.error.message)) {
      throw new HttpError(409, "idempotency_conflict", "This Idempotency-Key was already used with a different request body.");
    }
    if (/idempotency_retry/.test(res.error.message)) {
      throw new HttpError(409, "idempotency_in_progress", "A request with this Idempotency-Key is being processed. Retry shortly.");
    }
    must(res, "create payment");
  }
  const { transaction_id, replay } = res.data as { transaction_id: string; replay: boolean };
  const tx = (await loadTx({ id: transaction_id }))!;
  if (!replay) background(dispatchForTransaction(tx.id));
  const payment = await paymentJson(tx);
  return {
    status: replay ? 200 : 201,
    body: { success: true, payment_id: payment.payment_id, checkout_url: payment.checkout_url, status: payment.status,
            idempotent_replay: replay, payment },
  };
}

export async function cancelPayment(tx: TxRow, reason: "merchant" | "customer", source: string) {
  if (!OPEN_STATUSES.includes(tx.status)) {
    throw new HttpError(409, "payment_not_cancellable", `A payment with status "${tx.status}" cannot be cancelled.`);
  }
  must(await db().rpc("gw_cancel_payment", { p_tx: tx.id, p_reason: reason, p_source: source }), "cancel payment");
  background(dispatchForTransaction(tx.id));
  return (await loadTx({ id: tx.id }))!;
}

/**
 * Ask the provider (server-to-server) for the outcome of the latest attempt.
 * Never trusts a browser-reported status.
 */
export async function verifyWithProvider(tx: TxRow): Promise<{ tx: TxRow; verified: boolean; detail: string }> {
  const attempt = must(await db().from("payment_attempts")
    .select("id, status, provider_payment_id, payment_providers(code)")
    .eq("transaction_id", tx.id).is("group_member_id", null) // group shares are verified by group.ts
    .order("created_at", { ascending: false }).limit(1).maybeSingle(), "load attempt");

  if (!attempt) return { tx, verified: false, detail: "No payment attempt has been started on the checkout page yet." };
  if (["succeeded", "failed", "cancelled"].includes(attempt.status)) {
    return { tx, verified: true, detail: `The latest attempt was already verified as ${attempt.status}.` };
  }
  const code = (attempt.payment_providers as unknown as { code: string } | null)?.code ?? "";
  const adapter = adapterFor(code);
  if (!adapter || !adapter.isConfigured(tx.environment) || !attempt.provider_payment_id) {
    return { tx, verified: false, detail: `The ${code || "provider"} integration is not available, so the payment cannot be verified.` };
  }
  const result = await adapter.verifyPayment({
    environment: tx.environment, providerPaymentId: attempt.provider_payment_id,
    amountMinor: tx.amount_minor, currency: tx.currency,
  });
  must(await db().rpc("gw_apply_verification", {
    p_attempt: attempt.id, p_outcome: result.outcome, p_provider_reference: result.providerReference ?? null,
    p_payer_masked: result.payerMasked ?? null, p_failure_code: result.failureCode ?? null,
    p_failure_message: result.failureMessage ?? null, p_response: result.raw ?? {},
  }), "apply verification");
  background(dispatchForTransaction(tx.id));
  return { tx: (await loadTx({ id: tx.id }))!, verified: result.outcome !== "pending", detail: `Provider reported: ${result.outcome}.` };
}
