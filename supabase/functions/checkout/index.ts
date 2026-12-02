// Purpose Gateway — hosted checkout backend (public, guest customers).
//
// The checkout page only knows the unguessable session token from its URL
// (/checkout/cs_…). Responses contain only what a paying customer may see:
// merchant name/logo, description, amount, currency, items and the methods
// that are actually available. No merchant secrets, webhook URLs or metadata.
//
//   GET  /sessions/:token            session + payment summary + methods
//   POST /sessions/:token/attempts   start paying with a provider { provider_code, payer_account? }
//   POST /sessions/:token/cancel     customer cancels → returns merchant cancel URL
//   GET  /sessions/:token/return     after the provider redirect: verify server-side
//   POST /sessions/:token/group      start a group payment { organizer_name, friends: [{ name, phone }] }
//   POST /sessions/:token/group/cancel  cancel the group before anyone paid
//
// Group share links (a friend only knows their own gp_ token):
//   GET  /group/:invite              share page: merchant, order, your share, who has paid
//   POST /group/:invite/attempts     pay your share { provider_code, payer_account }
//   GET  /group/:invite/return       after the provider redirect: verify the share
import { db, must } from "../_shared/db.ts";
import { clientIp, env, errorResponse, HttpError, json, preflight, readJson, routePath } from "../_shared/http.ts";
import { cancelPayment, expireIfDue, loadTx, OPEN_STATUSES, verifyWithProvider, type TxRow } from "../_shared/payments.ts";
import { adapterFor, availability, type Environment } from "../_shared/providers.ts";
import {
  cancelGroup, createGroup, groupViewForOrganizer, loadGroupForTx, loadMemberByToken, shareView, startShareAttempt,
  verifyOpenShares, verifyShare,
} from "../_shared/group.ts";

const TOKEN_RE = /^cs_(test|live)_[0-9A-Za-z]{32}$/;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight("public")!;
  try {
    const path = routePath(req, "checkout");
    const g = path.match(/^\/group\/([^/]+)(\/(attempts|return))?$/);
    if (g) return await groupShare(req, g[1], g[3]);
    const m = path.match(/^\/sessions\/([^/]+)(\/(attempts|cancel|return|group|group\/cancel))?$/);
    if (!m) throw new HttpError(404, "not_found", "Not found.");
    const [, token, , action] = m;
    if (!TOKEN_RE.test(token)) throw new HttpError(404, "session_not_found", "This checkout link is invalid.");

    const tx = await loadByToken(token);
    if (!action && req.method === "GET") return json(await sessionView(tx), 200, "public");
    if (action === "attempts" && req.method === "POST") return await startAttempt(req, tx);
    if (action === "group" && req.method === "POST") {
      await createGroup(tx, await readJson(req, 4096));
      return json(await sessionView((await loadTx({ id: tx.id }))!), 201, "public");
    }
    if (action === "group/cancel" && req.method === "POST") {
      await cancelGroup(tx);
      return json(await sessionView((await loadTx({ id: tx.id }))!), 200, "public");
    }
    if (action === "cancel" && req.method === "POST") {
      const grp = await loadGroupForTx(tx);
      if (grp && grp.group.collected_minor > 0 && OPEN_STATUSES.includes(tx.status)) {
        throw new HttpError(409, "group_has_payments", "Some of your group have already paid, so this payment can't be cancelled here.");
      }
      const updated = OPEN_STATUSES.includes(tx.status) ? await cancelPayment(tx, "customer", "checkout") : tx;
      return json({ ...(await sessionView(updated)) }, 200, "public");
    }
    if (action === "return" && req.method === "GET") {
      const r = await verifyWithProvider(tx);
      await verifyOpenShares(tx);
      return json({ verified: r.verified, ...(await sessionView((await loadTx({ id: tx.id }))!)) }, 200, "public");
    }
    throw new HttpError(405, "method_not_allowed", "Method not allowed.");
  } catch (err) {
    return errorResponse(err, "public");
  }
});

async function loadByToken(token: string): Promise<TxRow> {
  const session = must(await db().from("checkout_sessions").select("id").eq("public_token", token).maybeSingle(), "load session");
  if (!session) throw new HttpError(404, "session_not_found", "This checkout link is invalid.");
  const tx = must(await db().from("transactions").select("id").eq("checkout_session_id", session.id).maybeSingle(), "load payment");
  if (!tx) throw new HttpError(404, "session_not_found", "This checkout link is invalid.");
  return await expireIfDue((await loadTx({ id: tx.id }))!);
}

/** Where to send the customer once the payment reached a final state. */
function merchantRedirect(tx: TxRow, publicStatus: string, orderRef: string | null): string | null {
  const s = tx.checkout_sessions;
  if (!s) return null;
  const base = publicStatus === "succeeded" ? s.success_url : ["cancelled", "expired"].includes(publicStatus) ? s.cancel_url : null;
  if (!base) return null;
  const u = new URL(base);
  // Informational only: merchants must confirm with GET /v1/payments/:id or the signed webhook.
  u.searchParams.set("payment_id", tx.public_id);
  u.searchParams.set("status", publicStatus);
  if (orderRef) u.searchParams.set("order_id", orderRef);
  return u.toString();
}

async function sessionView(tx: TxRow) {
  const detail = must(await db().from("transactions").select(
    "public_id, status, failure_code, failure_message, amount_minor, currency, description, merchant_order_ref, environment, paid_at, " +
    "merchants(business_name, logo_url, website_url), orders(order_number, metadata), checkout_sessions(expires_at, status)",
  ).eq("id", tx.id).single(), "load checkout") as unknown as {
    public_id: string; status: string; failure_code: string | null; failure_message: string | null; amount_minor: number;
    currency: string; description: string | null; merchant_order_ref: string | null; environment: Environment; paid_at: string | null;
    merchants: { business_name: string; logo_url: string | null; website_url: string | null };
    orders: { order_number: string; metadata: { items?: unknown[] } } | null;
    checkout_sessions: { expires_at: string; status: string } | null;
  };
  const publicStatus = detail.status === "cancelled" && detail.failure_code === "expired" ? "expired" : detail.status;
  return {
    payment: {
      payment_id: detail.public_id,
      status: publicStatus,
      amount: Math.round(detail.amount_minor) / 100,
      amount_minor: detail.amount_minor,
      currency: detail.currency,
      description: detail.description,
      order_id: detail.merchant_order_ref,
      reference: detail.orders?.order_number ?? null,
      items: Array.isArray(detail.orders?.metadata?.items) ? detail.orders!.metadata.items : [],
      environment: detail.environment,
      expires_at: detail.checkout_sessions?.expires_at ?? null,
      paid_at: detail.paid_at,
      last_error: detail.failure_message && publicStatus === "pending" ? detail.failure_message : null,
    },
    merchant: {
      name: detail.merchants.business_name,
      logo_url: detail.merchants.logo_url,
      website_url: detail.merchants.website_url,
    },
    methods: await methodsFor(detail.environment),
    group: await groupViewForOrganizer(tx),
    redirect_url: merchantRedirect(tx, publicStatus, detail.merchant_order_ref),
  };
}

/** Methods with per-provider availability. Only credentialed, verified integrations are payable. */
async function methodsFor(environment: Environment) {
  const providers = must(await db().from("payment_providers")
    .select("code, name, name_bn, logo_url, is_active, integration_status, account_number_length, sort_order, payment_methods(code), provider_operators(legal_name)")
    .order("sort_order"), "load providers") as unknown as Array<{
      code: string; name: string; name_bn: string | null; logo_url: string | null; is_active: boolean; integration_status: string;
      account_number_length: number | null; sort_order: number; payment_methods: { code: string } | null; provider_operators: { legal_name: string } | null;
    }>;
  const byMethod: Record<string, unknown[]> = {};
  for (const p of providers) {
    const method = p.payment_methods?.code ?? "other";
    const a = availability(p, environment);
    (byMethod[method] ??= []).push({
      code: p.code, name: p.name, name_bn: p.name_bn, operator_name: p.provider_operators?.legal_name ?? null,
      logo_url: p.logo_url, account_number_length: p.account_number_length,
      available: a.available, reason: a.available ? null : a.reason,
      demo: a.available && adapterFor(p.code)?.demo === true,
    });
  }
  const mfsAvailable = ((byMethod.mobile_banking ?? []) as Array<{ available: boolean }>).some((p) => p.available);
  const summary = (code: string, guestSupported: boolean) => {
    const list = (byMethod[code] ?? []) as Array<{ available: boolean }>;
    // Group shares are paid with mobile banking, so the group method also needs an MFS provider.
    const available = guestSupported && list.some((p) => p.available) && (code !== "group" || mfsAvailable);
    return { code, available, reason: available ? null : guestSupported ? "integration_pending" : "not_supported", providers: list };
  };
  return [
    summary("card", true),
    summary("mobile_banking", true),
    summary("wallet", true),
    summary("group", true),
  ];
}

async function startAttempt(req: Request, tx: TxRow): Promise<Response> {
  if (!OPEN_STATUSES.includes(tx.status)) throw new HttpError(409, "payment_closed", "This payment can no longer be paid.");
  if (await loadGroupForTx(tx)) {
    throw new HttpError(409, "group_in_progress", "A group payment is in progress for this order. Cancel the group first to pay another way.");
  }
  const body = await readJson(req, 4096);
  const code = typeof body.provider_code === "string" ? body.provider_code : "";
  const provider = must(await db().from("payment_providers")
    .select("id, code, name, is_active, integration_status, payment_method_id").eq("code", code).maybeSingle(), "load provider");
  if (!provider) throw new HttpError(422, "validation_error", "Unknown payment provider.", { field: "provider_code" });

  const a = availability(provider, tx.environment);
  const adapter = adapterFor(provider.code);
  if (!a.available || !adapter) {
    throw new HttpError(409, "provider_unavailable", `${provider.name} payments are not available yet: the integration is pending.`, { reason: a.available ? "integration_pending" : a.reason });
  }

  const payer = typeof body.payer_account === "string" ? body.payer_account.replace(/[^\d+]/g, "").slice(0, 16) : undefined;
  const attempt = must(await db().from("payment_attempts").insert({
    transaction_id: tx.id, merchant_id: tx.merchant_id, environment: tx.environment, provider_id: provider.id,
    status: "created", client_ip: clientIp(req), user_agent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
  }).select("id").single(), "create attempt") as { id: string };

  const merchant = must(await db().from("merchants").select("business_name").eq("id", tx.merchant_id).single(), "load merchant") as { business_name: string };
  const created = await adapter.createPayment({
    environment: tx.environment, paymentId: tx.public_id, attemptId: attempt.id, amountMinor: tx.amount_minor,
    currency: tx.currency, description: null, merchantName: merchant.business_name, payerAccount: payer,
    callbackUrl: `${env("CHECKOUT_BASE_URL").replace(/\/+$/, "")}/checkout/${tx.checkout_sessions!.public_token}?return=1`,
  });
  must(await db().from("payment_attempts").update({
    status: "redirected", provider_payment_id: created.providerPaymentId, redirect_url: created.redirectUrl, provider_response: created.raw ?? {},
  }).eq("id", attempt.id), "update attempt");
  must(await db().from("transactions").update({ status: "requires_action", payment_method_id: provider.payment_method_id, provider_id: provider.id })
    .eq("id", tx.id).in("status", OPEN_STATUSES), "mark requires_action");
  return json({ redirect_url: created.redirectUrl }, 200, "public");
}

/** A friend's share page. Exposes only that member's link-scoped data. */
async function groupShare(req: Request, invite: string, action: string | undefined): Promise<Response> {
  const { member, txId } = await loadMemberByToken(invite);
  let tx = await expireIfDue((await loadTx({ id: txId }))!);
  if (action === "attempts" && req.method === "POST") {
    return json(await startShareAttempt(req, invite, await readJson(req, 4096), tx), 200, "public");
  }
  if (action === "return" && req.method === "GET") {
    await verifyShare(member.id);
    tx = (await loadTx({ id: txId }))!;
  } else if (action || req.method !== "GET") {
    throw new HttpError(405, "method_not_allowed", "Method not allowed.");
  }
  const view = await sessionView(tx);
  const mfs = (view.methods.find((m) => m.code === "mobile_banking")?.providers ?? []) as unknown[];
  // Only the organizer's own link leads back to the checkout session (friends never see the session token).
  const checkoutUrl = member.is_organizer && tx.checkout_sessions
    ? `${env("CHECKOUT_BASE_URL").replace(/\/+$/, "")}/checkout/${tx.checkout_sessions.public_token}`
    : null;
  return json({
    ...(await shareView(invite, view.payment.status, view.merchant, view.payment)), providers: mfs, checkout_url: checkoutUrl,
  }, 200, "public");
}
