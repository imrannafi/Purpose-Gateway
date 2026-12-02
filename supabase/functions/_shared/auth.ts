// Merchant API key authentication (server-to-server) and dashboard user auth.
import { db, must } from "./db.ts";
import { randomBase62, sha256Hex } from "./crypto.ts";
import { clientIp, HttpError } from "./http.ts";
import type { Environment } from "./providers.ts";

export interface Merchant {
  id: string; business_name: string; logo_url: string | null; website_url: string | null;
  status: string; live_mode_enabled: boolean; deleted_at: string | null;
}
export interface ApiContext { merchant: Merchant; apiKeyId: string; environment: Environment }

const SECRET_RE = /^sk_(test|live)_[0-9A-Za-z]{40}$/;

export async function authenticateApiKey(req: Request): Promise<ApiContext> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) throw new HttpError(401, "missing_api_key", "Send your secret key as: Authorization: Bearer sk_test_…");
  if (token.startsWith("pk_")) throw new HttpError(401, "publishable_key_not_allowed", "Use your secret key (sk_…) for server API calls. Publishable keys cannot create or read payments.");
  if (!SECRET_RE.test(token)) throw new HttpError(401, "invalid_api_key", "Invalid API key.");

  const hash = await sha256Hex(token);
  const key = must(await db().from("api_keys")
    .select("id, environment, key_type, status, expires_at, revoked_at, allowed_ips, merchants(id, business_name, logo_url, website_url, status, live_mode_enabled, deleted_at)")
    .eq("key_hash", hash).maybeSingle(), "look up API key");

  const environment = token.startsWith("sk_live_") ? "live" : "test";
  if (!key || key.key_type !== "secret" || key.environment !== environment) throw new HttpError(401, "invalid_api_key", "Invalid API key.");
  if (key.status !== "active" || key.revoked_at) throw new HttpError(401, "api_key_revoked", "This API key has been revoked.");
  if (key.expires_at && new Date(key.expires_at) < new Date()) throw new HttpError(401, "api_key_expired", "This API key has expired.");

  const merchant = key.merchants as unknown as Merchant;
  if (!merchant || merchant.deleted_at || ["suspended", "closed"].includes(merchant.status)) {
    throw new HttpError(403, "merchant_inactive", "This merchant account is not active.");
  }
  if (environment === "live" && (merchant.status !== "active" || !merchant.live_mode_enabled)) {
    throw new HttpError(403, "live_mode_disabled", "Live mode is not enabled for this merchant yet. Use your test key.");
  }
  if (Array.isArray(key.allowed_ips) && key.allowed_ips.length) {
    const ip = clientIp(req);
    if (!ip || !key.allowed_ips.includes(ip)) throw new HttpError(403, "ip_not_allowed", "Requests from this IP address are not allowed for this key.");
  }

  // Best-effort usage stamp (not awaited by callers' critical path).
  db().from("api_keys").update({ last_used_at: new Date().toISOString(), last_used_ip: clientIp(req) }).eq("id", key.id)
    .then(() => {}, () => {});
  return { merchant, apiKeyId: key.id, environment };
}

/** Create a fresh publishable + secret key pair, revoking the environment's previous active keys. */
export async function rollKeyPair(merchantId: string, environment: Environment, profileId: string) {
  const now = new Date().toISOString();
  must(await db().from("api_keys").update({ status: "revoked", revoked_at: now, revoked_by: profileId })
    .eq("merchant_id", merchantId).eq("environment", environment).eq("status", "active"), "revoke previous keys");

  const pk = `pk_${environment}_${randomBase62(40)}`;
  const sk = `sk_${environment}_${randomBase62(40)}`;
  const label = environment === "live" ? "Live" : "Test";
  const rows = must(await db().from("api_keys").insert([
    { merchant_id: merchantId, name: `${label} publishable key`, environment, key_type: "publishable",
      key_prefix: `pk_${environment}_`, last_four: pk.slice(-4), key_hash: await sha256Hex(pk), publishable_key: pk, created_by: profileId },
    { merchant_id: merchantId, name: `${label} secret key`, environment, key_type: "secret",
      key_prefix: `sk_${environment}_`, last_four: sk.slice(-4), key_hash: await sha256Hex(sk), created_by: profileId },
  ]).select("id, key_type"), "create keys");
  return { publishable_key: pk, secret_key: sk, key_ids: rows };
}

/* ------------------------------ dashboard users ------------------------------ */

export interface DashboardUser { id: string; email: string | null; isAdmin: boolean }

export async function authenticateUser(req: Request): Promise<DashboardUser> {
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) throw new HttpError(401, "unauthenticated", "Sign in required.");
  const { data, error } = await db().auth.getUser(jwt);
  if (error || !data.user) throw new HttpError(401, "unauthenticated", "Your session has expired. Please sign in again.");
  const admin = await db().from("admin_users").select("profile_id").eq("profile_id", data.user.id)
    .eq("status", "active").is("deleted_at", null).maybeSingle();
  return { id: data.user.id, email: data.user.email ?? null, isAdmin: !!admin.data };
}

export type Role = "owner" | "admin" | "finance" | "developer" | "support" | "viewer";

/** Membership check; platform admins pass. Returns the merchant row. */
export async function requireMember(user: DashboardUser, merchantId: string, roles?: Role[]): Promise<Merchant> {
  if (!/^[0-9a-f-]{36}$/i.test(merchantId)) throw new HttpError(404, "merchant_not_found", "Merchant not found.");
  const merchant = must(await db().from("merchants").select("id, business_name, logo_url, website_url, status, live_mode_enabled, deleted_at")
    .eq("id", merchantId).maybeSingle(), "load merchant") as Merchant | null;
  if (!merchant || merchant.deleted_at) throw new HttpError(404, "merchant_not_found", "Merchant not found.");
  if (user.isAdmin) return merchant;
  const m = must(await db().from("merchant_members").select("role").eq("merchant_id", merchantId)
    .eq("profile_id", user.id).eq("status", "active").maybeSingle(), "check membership");
  if (!m) throw new HttpError(404, "merchant_not_found", "Merchant not found.");
  if (roles && !roles.includes(m.role as Role)) throw new HttpError(403, "forbidden", "Your role does not allow this action.");
  return merchant;
}

export function assertEnvironmentAllowed(merchant: Merchant, environment: Environment) {
  if (environment === "live" && (merchant.status !== "active" || !merchant.live_mode_enabled)) {
    throw new HttpError(403, "live_mode_disabled", "Live mode must be approved by Purpose Gateway before live keys or payments can be used.");
  }
  if (["suspended", "closed"].includes(merchant.status)) throw new HttpError(403, "merchant_inactive", "This merchant account is not active.");
}
