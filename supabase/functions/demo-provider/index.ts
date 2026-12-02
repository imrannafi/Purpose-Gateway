// Purpose Gateway — demo provider simulator backend (university showcase).
//
// Stands in for a mobile-banking provider's hosted payment page. The checkout
// sends the customer to /demo-pay/<dpay_id> (checkout site), which calls:
//
//   GET  /payments/:id             what the provider page shows (incl. the demo OTP)
//   POST /payments/:id/authorize   { otp, simulate?: "insufficient_balance" | "limit_exceeded" }
//   POST /payments/:id/cancel      customer cancels on the provider page
//
// After a decision the simulator notifies the gateway (like a provider IPN):
// the gateway verifies the outcome server-to-server, updates the payment and
// queues the merchant's signed webhook, even if the customer closes the tab.
// No real money moves, and no real OTP or PIN is ever requested.
import { db, must } from "../_shared/db.ts";
import { DEMO_WALLET_BALANCE_MINOR, demoTrxId, maskPayer } from "../_shared/demo_provider.ts";
import { verifyShare } from "../_shared/group.ts";
import { errorResponse, HttpError, json, preflight, readJson, routePath } from "../_shared/http.ts";
import { loadTx, verifyWithProvider } from "../_shared/payments.ts";

const ID_RE = /^dpay_[0-9A-Za-z]{32}$/;
const MAX_OTP_ATTEMPTS = 3;

interface DemoRow {
  id: string; attempt_id: string; provider_code: string; environment: string; merchant_name: string;
  kind: "mfs" | "card" | "wallet"; scenario: string | null;
  amount_minor: number; currency: string; payer_account: string | null; otp: string; otp_attempts: number;
  status: "pending" | "authorized" | "declined" | "failed"; failure_code: string | null; failure_message: string | null;
  trx_id: string | null; return_url: string; expires_at: string; decided_at: string | null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight("public")!;
  try {
    const m = routePath(req, "demo-provider").match(/^\/payments\/([^/]+)(\/(authorize|cancel))?$/);
    if (!m) throw new HttpError(404, "not_found", "Not found.");
    const [, id, , action] = m;
    if (!ID_RE.test(id)) throw new HttpError(404, "demo_payment_not_found", "This demo payment link is invalid.");

    let row = await load(id);
    row = await expireIfDue(row);

    if (!action && req.method === "GET") return json(await view(row), 200, "public");
    if (action === "authorize" && req.method === "POST") return json(await view(await authorize(req, row)), 200, "public");
    if (action === "cancel" && req.method === "POST") {
      const updated = row.status === "pending"
        ? await decide(row, { status: "declined", failure_code: "customer_cancelled", failure_message: "You cancelled the payment on the provider page." })
        : row;
      return json(await view(updated), 200, "public");
    }
    throw new HttpError(405, "method_not_allowed", "Method not allowed.");
  } catch (err) {
    return errorResponse(err, "public");
  }
});

async function load(id: string): Promise<DemoRow> {
  const row = must(await db().from("demo_provider_payments").select("*").eq("id", id).maybeSingle(), "load demo payment") as DemoRow | null;
  if (!row) throw new HttpError(404, "demo_payment_not_found", "This demo payment link is invalid.");
  return row;
}

async function expireIfDue(row: DemoRow): Promise<DemoRow> {
  if (row.status !== "pending" || new Date(row.expires_at) > new Date()) return row;
  return await decide(row, { status: "failed", failure_code: "provider_timeout", failure_message: "The provider session timed out before the payment was approved." });
}

/** Record the outcome once (first decision wins), then let the gateway verify it. */
async function decide(row: DemoRow, patch: Partial<DemoRow>): Promise<DemoRow> {
  const updated = must(await db().from("demo_provider_payments")
    .update({ ...patch, decided_at: new Date().toISOString() })
    .eq("id", row.id).eq("status", "pending").select("*").maybeSingle(), "update demo payment") as DemoRow | null;
  const fresh = updated ?? await load(row.id);
  await notifyGateway(fresh);
  return fresh;
}

/** Provider → gateway notification (IPN). Verification is idempotent. */
async function notifyGateway(row: DemoRow): Promise<void> {
  try {
    const attempt = must(await db().from("payment_attempts").select("transaction_id, group_member_id").eq("id", row.attempt_id).maybeSingle(), "load attempt") as
      { transaction_id: string; group_member_id: string | null } | null;
    if (!attempt) return;
    if (attempt.group_member_id) { await verifyShare(attempt.group_member_id); return; }
    const tx = await loadTx({ id: attempt.transaction_id });
    if (tx) await verifyWithProvider(tx);
  } catch (e) {
    // The customer's return to the checkout verifies again, so this is not fatal.
    console.error("demo IPN failed", e instanceof Error ? e.message : e);
  }
}

async function authorize(req: Request, row: DemoRow): Promise<DemoRow> {
  if (row.status !== "pending") throw new HttpError(409, "demo_payment_closed", "This payment has already been processed.");
  const body = await readJson(req, 1024);
  const otp = typeof body.otp === "string" ? body.otp.replace(/\D/g, "") : "";
  if (!/^\d{6}$/.test(otp)) throw new HttpError(422, "validation_error", "Enter the 6-digit verification code.", { field: "otp" });

  if (otp !== row.otp) {
    const attempts = row.otp_attempts + 1;
    if (attempts >= MAX_OTP_ATTEMPTS) {
      await db().from("demo_provider_payments").update({ otp_attempts: attempts }).eq("id", row.id);
      await decide(row, { status: "failed", failure_code: "otp_attempts_exceeded", failure_message: "Too many incorrect verification codes." });
      throw new HttpError(422, "otp_attempts_exceeded", "Too many incorrect codes. The payment was cancelled; no money was taken.", { field: "otp", final: true });
    }
    must(await db().from("demo_provider_payments").update({ otp_attempts: attempts }).eq("id", row.id).eq("status", "pending"), "count otp attempt");
    const left = MAX_OTP_ATTEMPTS - attempts;
    throw new HttpError(422, "invalid_otp", `Incorrect verification code. ${left} attempt${left === 1 ? "" : "s"} left.`, { field: "otp", attempts_left: left });
  }

  const name = await providerName(row.provider_code);
  // Cards: the test card decides. Wallet: the demo balance decides first.
  const simulate = row.kind === "card" ? (row.scenario ?? "approve")
    : row.scenario === "insufficient_balance" ? "insufficient_balance"
    : typeof body.simulate === "string" ? body.simulate : "";
  if (simulate === "card_declined") {
    return await decide(row, { status: "failed", failure_code: "card_declined", failure_message: "Your card was declined by the issuing bank." });
  }
  if (simulate === "insufficient_funds") {
    return await decide(row, { status: "failed", failure_code: "insufficient_funds", failure_message: "Your card has insufficient funds." });
  }
  if (simulate === "insufficient_balance") {
    return await decide(row, { status: "failed", failure_code: "insufficient_balance", failure_message: `Insufficient balance in your ${name} account.` });
  }
  if (simulate === "limit_exceeded") {
    return await decide(row, { status: "failed", failure_code: "limit_exceeded", failure_message: `This payment exceeds your ${name} transaction limit.` });
  }
  return await decide(row, { status: "authorized", trx_id: demoTrxId(row.provider_code), failure_code: null, failure_message: null });
}

async function providerName(code: string): Promise<string> {
  const p = must(await db().from("payment_providers").select("name").eq("code", code).maybeSingle(), "load provider") as { name: string } | null;
  return p?.name ?? code;
}

async function view(row: DemoRow) {
  const provider = must(await db().from("payment_providers")
    .select("code, name, name_bn, logo_url, account_number_length, provider_operators(legal_name)")
    .eq("code", row.provider_code).maybeSingle(), "load provider") as unknown as {
      code: string; name: string; name_bn: string | null; logo_url: string | null; provider_operators: { legal_name: string } | null;
    } | null;
  const pending = row.status === "pending";
  return {
    demo: true,
    demo_payment_id: row.id,
    status: row.status,
    provider: {
      code: row.provider_code,
      name: provider?.name ?? row.provider_code,
      name_bn: provider?.name_bn ?? null,
      logo_url: provider?.logo_url ?? null,
      operator_name: provider?.provider_operators?.legal_name ?? null,
    },
    merchant_name: row.merchant_name,
    amount: Math.round(row.amount_minor) / 100,
    amount_minor: row.amount_minor,
    currency: row.currency,
    payer_masked: maskPayer(row.kind, row.payer_account) ?? null,
    kind: row.kind,
    // Cards: the outcome is set by the test card, shown so the presenter knows what will happen.
    card_scenario: row.kind === "card" ? row.scenario : null,
    wallet_balance_minor: row.kind === "wallet" ? DEMO_WALLET_BALANCE_MINOR : null,
    environment: row.environment,
    expires_at: row.expires_at,
    // The demo "SMS": shown on the simulator page instead of being texted to a phone.
    demo_otp: pending ? row.otp : null,
    otp_attempts_left: pending ? MAX_OTP_ATTEMPTS - row.otp_attempts : 0,
    trx_id: row.status === "authorized" ? row.trx_id : null,
    failure_code: row.failure_code,
    failure_message: row.failure_message,
    // Our own checkout page (stored server-side when the attempt was created), never taken from the browser.
    return_url: row.return_url,
  };
}
