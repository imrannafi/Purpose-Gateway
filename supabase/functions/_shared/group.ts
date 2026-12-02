// Group payments (demo): the customer (organizer) splits the order between
// 2–5 people. Everyone gets a private share link (/group/<gp_token> on the
// checkout site) and pays their share with any available mobile-banking
// provider. Each share is verified server-to-server like any other provider
// payment; the payment succeeds when every share has been collected
// (gw_apply_share_verification).
import { db, must } from "./db.ts";
import { randomBase62 } from "./crypto.ts";
import { clientIp, env, HttpError } from "./http.ts";
import { adapterFor, availability } from "./providers.ts";
import { OPEN_STATUSES, type TxRow } from "./payments.ts";
import { background, dispatchForTransaction } from "./webhooks.ts";

export const INVITE_RE = /^gp_[0-9A-Za-z]{32}$/;
const MIN_SHARE_MINOR = 1_000; // ৳10, the gateway minimum per payment
const base = () => env("CHECKOUT_BASE_URL").replace(/\/+$/, "");
export const shareUrl = (token: string) => `${base()}/group/${token}`;

interface GroupRow {
  id: string; order_id: string; share_code: string; total_minor: number; collected_minor: number; status: string; expires_at: string;
}
interface MemberRow {
  id: string; group_payment_id: string; display_name: string; phone: string | null; is_organizer: boolean;
  share_minor: number; invite_token: string; status: string; paid_at: string | null; viewed_at: string | null;
}

export async function loadGroupForTx(tx: { id: string }): Promise<{ group: GroupRow; members: MemberRow[] } | null> {
  const t = must(await db().from("transactions").select("order_id").eq("id", tx.id).single(), "load payment") as { order_id: string | null };
  if (!t.order_id) return null;
  const group = must(await db().from("group_payments").select("*").eq("order_id", t.order_id).maybeSingle(), "load group") as GroupRow | null;
  if (!group || group.status === "cancelled") return null;
  const members = must(await db().from("group_payment_members").select("*").eq("group_payment_id", group.id)
    .order("is_organizer", { ascending: false }).order("created_at"), "load members") as MemberRow[];
  return { group, members };
}

/** Split `total` equally; the organizer (first) absorbs the rounding remainder. */
function equalShares(total: number, n: number): number[] {
  const each = Math.floor(total / n / 100) * 100; // whole taka
  const shares = Array(n).fill(each);
  shares[0] = total - each * (n - 1);
  return shares;
}

export async function createGroup(tx: TxRow, body: Record<string, unknown>) {
  if (!OPEN_STATUSES.includes(tx.status)) throw new HttpError(409, "payment_closed", "This payment can no longer be paid.");
  if (await loadGroupForTx(tx)) throw new HttpError(409, "group_exists", "A group payment has already been started for this order.");
  const provider = must(await db().from("payment_providers").select("id, code, is_active, integration_status, payment_method_id")
    .eq("code", "group").maybeSingle(), "load group provider") as { id: number; code: string; is_active: boolean; integration_status: string; payment_method_id: number } | null;
  if (!provider || !availability(provider, tx.environment).available) {
    throw new HttpError(409, "provider_unavailable", "Group payments are not available.");
  }

  const organizer = String(body.organizer_name ?? "").trim().slice(0, 80);
  if (!organizer) throw new HttpError(422, "validation_error", "Enter your name.", { field: "organizer_name" });
  const raw = Array.isArray(body.friends) ? body.friends : [];
  if (raw.length < 1 || raw.length > 4) throw new HttpError(422, "validation_error", "Add 1 to 4 friends.", { field: "friends" });
  const friends = raw.map((f, i) => {
    const o = (f ?? {}) as Record<string, unknown>;
    const name = String(o.name ?? "").trim().slice(0, 80);
    const phone = String(o.phone ?? "").replace(/[\s-]/g, "");
    if (!name) throw new HttpError(422, "validation_error", `Enter a name for friend ${i + 1}.`, { field: `friends[${i}].name` });
    if (!/^(\+?880|0)?1[3-9]\d{8}$/.test(phone)) throw new HttpError(422, "validation_error", `Enter a valid mobile number for ${name}.`, { field: `friends[${i}].phone` });
    return { name, phone: "+880" + phone.slice(-10) };
  });

  const n = friends.length + 1;
  if (Math.floor(tx.amount_minor / n) < MIN_SHARE_MINOR) {
    throw new HttpError(422, "validation_error", `Each share must be at least ৳10. Split between fewer people.`, { field: "friends" });
  }
  const shares = equalShares(tx.amount_minor, n);
  const t = must(await db().from("transactions").select("order_id").eq("id", tx.id).single(), "load payment") as { order_id: string };

  const group = must(await db().from("group_payments").insert({
    order_id: t.order_id, share_code: `GRP-${randomBase62(8).toUpperCase()}`, split_type: "equal",
    total_minor: tx.amount_minor, currency: tx.currency, expires_at: tx.checkout_sessions?.expires_at,
  }).select("id").single(), "create group") as { id: string };
  // Every row lists every column: in a multi-row insert, missing keys become NULL rather than the default.
  const inserted = await db().from("group_payment_members").insert([
    { group_payment_id: group.id, display_name: organizer, phone: null, is_organizer: true, share_minor: shares[0], invite_token: `gp_${randomBase62(32)}` },
    ...friends.map((f, i) => ({
      group_payment_id: group.id, display_name: f.name, phone: f.phone, is_organizer: false, share_minor: shares[i + 1], invite_token: `gp_${randomBase62(32)}`,
    })),
  ]);
  if (inserted.error) {
    await db().from("group_payments").delete().eq("id", group.id);
    must(inserted, "create members");
  }
  must(await db().from("transactions").update({ status: "requires_action", payment_method_id: provider.payment_method_id, provider_id: provider.id })
    .eq("id", tx.id).in("status", OPEN_STATUSES), "mark group payment");
}

/** Cancel a group before anyone has paid, so the customer can choose another method. */
export async function cancelGroup(tx: TxRow) {
  const g = await loadGroupForTx(tx);
  if (!g) return;
  if (g.group.collected_minor > 0) throw new HttpError(409, "group_has_payments", "Someone has already paid their share, so this group can't be cancelled.");
  // Nobody has paid, so remove the group (members and their share attempts cascade); one group per order.
  must(await db().from("group_payments").delete().eq("id", g.group.id).eq("collected_minor", 0), "cancel group");
  must(await db().from("transactions").update({ status: "pending", payment_method_id: null, provider_id: null })
    .eq("id", tx.id).eq("status", "requires_action"), "reopen payment");
}

/** Group status for the organizer's checkout (includes everyone's share links). */
export async function groupViewForOrganizer(tx: TxRow) {
  const g = await loadGroupForTx(tx);
  if (!g) return null;
  return {
    share_code: g.group.share_code,
    status: g.group.status,
    total_minor: g.group.total_minor,
    collected_minor: g.group.collected_minor,
    members: g.members.map((m) => ({
      name: m.display_name, is_organizer: m.is_organizer, share_minor: m.share_minor, status: m.status,
      paid_at: m.paid_at, share_url: shareUrl(m.invite_token), phone_masked: m.phone ? `${m.phone.slice(0, 6)}••••${m.phone.slice(-2)}` : null,
    })),
  };
}

export async function loadMemberByToken(token: string) {
  if (!INVITE_RE.test(token)) throw new HttpError(404, "share_not_found", "This share link is invalid.");
  const member = must(await db().from("group_payment_members").select("*").eq("invite_token", token).maybeSingle(), "load member") as MemberRow | null;
  if (!member) throw new HttpError(404, "share_not_found", "This share link is invalid.");
  const group = must(await db().from("group_payments").select("*").eq("id", member.group_payment_id).single(), "load group") as GroupRow;
  const tx = must(await db().from("transactions").select("id").eq("order_id", group.order_id).maybeSingle(), "load payment") as { id: string } | null;
  if (!tx) throw new HttpError(404, "share_not_found", "This share link is invalid.");
  return { member, group, txId: tx.id };
}

/** Start paying one share: creates a share attempt and the provider (demo) payment. */
export async function startShareAttempt(req: Request, token: string, body: Record<string, unknown>, tx: TxRow) {
  const { member, group } = await loadMemberByToken(token);
  if (group.status === "cancelled") throw new HttpError(409, "group_cancelled", "This group payment was cancelled.");
  if (member.status === "paid") throw new HttpError(409, "share_paid", "This share has already been paid.");
  if (!OPEN_STATUSES.includes(tx.status)) throw new HttpError(409, "payment_closed", "This payment can no longer be paid.");

  const code = typeof body.provider_code === "string" ? body.provider_code : "";
  const provider = must(await db().from("payment_providers")
    .select("id, code, name, is_active, integration_status, payment_methods(code)").eq("code", code).maybeSingle(), "load provider") as
    { id: number; code: string; name: string; is_active: boolean; integration_status: string; payment_methods: { code: string } | null } | null;
  if (!provider || provider.payment_methods?.code !== "mobile_banking") {
    throw new HttpError(422, "validation_error", "Choose a mobile banking provider.", { field: "provider_code" });
  }
  const adapter = adapterFor(provider.code);
  if (!availability(provider, tx.environment).available || !adapter) {
    throw new HttpError(409, "provider_unavailable", `${provider.name} payments are not available.`);
  }
  const payer = typeof body.payer_account === "string" ? body.payer_account.replace(/[^\d+]/g, "").slice(0, 16) : undefined;
  const attempt = must(await db().from("payment_attempts").insert({
    transaction_id: tx.id, merchant_id: tx.merchant_id, environment: tx.environment, provider_id: provider.id,
    group_member_id: member.id, status: "created", client_ip: clientIp(req), user_agent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
  }).select("id").single(), "create share attempt") as { id: string };
  const merchant = must(await db().from("merchants").select("business_name").eq("id", tx.merchant_id).single(), "load merchant") as { business_name: string };

  const created = await adapter.createPayment({
    environment: tx.environment, paymentId: tx.public_id, attemptId: attempt.id, amountMinor: member.share_minor,
    currency: tx.currency, description: null, merchantName: merchant.business_name, payerAccount: payer,
    callbackUrl: `${shareUrl(member.invite_token)}?return=1`,
  });
  must(await db().from("payment_attempts").update({
    status: "redirected", provider_payment_id: created.providerPaymentId, redirect_url: created.redirectUrl, provider_response: created.raw ?? {},
  }).eq("id", attempt.id), "update share attempt");
  if (!member.viewed_at) await db().from("group_payment_members").update({ viewed_at: new Date().toISOString(), status: "viewed" }).eq("id", member.id).eq("status", "invited");
  return { redirect_url: created.redirectUrl };
}

/** Verify a member's latest share attempt with its provider. */
export async function verifyShare(memberId: string): Promise<void> {
  const attempt = must(await db().from("payment_attempts")
    .select("id, status, provider_payment_id, transaction_id, payment_providers(code), group_payment_members(share_minor)")
    .eq("group_member_id", memberId).order("created_at", { ascending: false }).limit(1).maybeSingle(), "load share attempt") as unknown as {
      id: string; status: string; provider_payment_id: string | null; transaction_id: string;
      payment_providers: { code: string } | null; group_payment_members: { share_minor: number } | null;
    } | null;
  if (!attempt || ["succeeded", "failed", "cancelled"].includes(attempt.status) || !attempt.provider_payment_id) return;
  const tx = must(await db().from("transactions").select("environment, currency").eq("id", attempt.transaction_id).single(), "load payment") as
    { environment: "test" | "live"; currency: string };
  const adapter = adapterFor(attempt.payment_providers?.code ?? "");
  if (!adapter || !adapter.isConfigured(tx.environment)) return;
  const result = await adapter.verifyPayment({
    environment: tx.environment, providerPaymentId: attempt.provider_payment_id,
    amountMinor: attempt.group_payment_members?.share_minor ?? 0, currency: tx.currency,
  });
  must(await db().rpc("gw_apply_share_verification", {
    p_attempt: attempt.id, p_outcome: result.outcome, p_provider_reference: result.providerReference ?? null,
    p_payer_masked: result.payerMasked ?? null, p_failure_code: result.failureCode ?? null,
    p_failure_message: result.failureMessage ?? null, p_response: result.raw ?? {},
  }), "apply share verification");
  background(dispatchForTransaction(attempt.transaction_id));
}

/** Verify every member with an unfinished share attempt (on the organizer's return). */
export async function verifyOpenShares(tx: { id: string }): Promise<void> {
  const g = await loadGroupForTx(tx);
  if (!g) return;
  for (const m of g.members) if (m.status !== "paid") await verifyShare(m.id);
}

/** What a friend sees on their share page (no other members' phone numbers or links). */
export async function shareView(token: string, txStatus: string, merchant: { name: string; logo_url: string | null }, payment: Record<string, unknown>) {
  const { member, group } = await loadMemberByToken(token);
  const members = must(await db().from("group_payment_members").select("display_name, is_organizer, share_minor, status")
    .eq("group_payment_id", group.id).order("is_organizer", { ascending: false }).order("created_at"), "load members") as
    { display_name: string; is_organizer: boolean; share_minor: number; status: string }[];
  const last = must(await db().from("payment_attempts").select("status, failure_message")
    .eq("group_member_id", member.id).order("created_at", { ascending: false }).limit(1).maybeSingle(), "load attempt") as
    { status: string; failure_message: string | null } | null;
  return {
    merchant,
    payment,
    payment_status: txStatus,
    group: {
      share_code: group.share_code, status: group.status, total_minor: group.total_minor, collected_minor: group.collected_minor,
      organizer: members.find((m) => m.is_organizer)?.display_name ?? null,
      members: members.map((m) => ({ name: m.display_name, is_organizer: m.is_organizer, share_minor: m.share_minor, paid: m.status === "paid" })),
    },
    you: {
      name: member.display_name, is_organizer: member.is_organizer, share_minor: member.share_minor, status: member.status,
      paid_at: member.paid_at, last_error: last?.status === "failed" ? last.failure_message : null,
    },
  };
}
