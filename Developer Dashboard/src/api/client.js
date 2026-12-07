/**
 * api: the single data-access layer for the developer portal, backed by the
 * shared Purpose Gateway Supabase database.
 *
 *  - Reads go straight to Supabase with the signed-in member's session. Row-level
 *    security limits every query to the merchant(s) the user belongs to.
 *  - Anything that needs a server-side secret (issuing API keys, webhook signing
 *    secrets, registering endpoints, sandbox payments, test webhooks) goes through
 *    the deployed `dashboard` Edge Function.
 *  - Documentation rows that still describe the pre-launch draft API are
 *    corrected with the reference in src/lib/apiReference.js.
 *
 * Every function returns a Promise and keeps the DTO shapes the UI already uses.
 */
import { supabase, SUPABASE_URL } from "../services/supabase";
import {
  CODE_SAMPLES, DOC_BODIES, ENDPOINTS, TUTORIAL_CHAPTERS, WEBHOOK_EVENTS, endpointMarkdown, isOutdated
} from "../lib/apiReference";

const KEY_ROLES = ["owner", "admin", "developer"];
const ROLE_LABEL = { owner: "Owner", admin: "Admin", finance: "Finance", developer: "Developer", support: "Support", viewer: "Viewer" };
const READ_KEY = "pg.developer.notifications.read";

const fail = (message, code) => Promise.reject(Object.assign(new Error(message), code ? { code } : {}));
const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
const readLocal = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const writeLocal = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ } };

/* ------------------------------------------------------------------ session */

let ctxPromise = null;
let sandboxEnv = true;          // mirrors user_preferences.sandbox_mode for env-scoped reads
const freshSecrets = {};        // environment → { id, token }: secret keys are shown once, kept in memory only

export function resetContext() { ctxPromise = null; }

/** Signed-in member: { user, profile, member: { role, merchant }, prefs }. */
export function memberContext() {
  if (!ctxPromise) {
    ctxPromise = (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw Object.assign(new Error("Please sign in."), { code: "signed_out" });
      const uid = session.user.id;
      const [profileRes, membersRes, prefsRes] = await Promise.all([
        supabase.from("profiles").select("id, full_name, email, avatar_url, job_title").eq("id", uid).maybeSingle(),
        supabase.from("merchant_members")
          .select("role, display_title, merchant_id, created_at, merchants(id, business_name, merchant_code, status, mode, live_mode_enabled)")
          .eq("profile_id", uid).eq("status", "active").order("created_at"),
        supabase.from("user_preferences").select("*").eq("profile_id", uid).maybeSingle(),
      ]);
      if (membersRes.error) throw new Error(membersRes.error.message);
      const members = (membersRes.data || []).filter((m) => m.merchants);
      const prefs = prefsRes.data || null;
      // The merchant chosen in another dashboard wins; otherwise prefer a role that can manage keys.
      const member = members.find((m) => prefs && m.merchant_id === prefs.active_merchant_id)
        || members.find((m) => KEY_ROLES.includes(m.role))
        || members[0];
      if (!member) throw Object.assign(new Error("This account isn't a member of any merchant yet."), { code: "no_merchant", email: session.user.email });
      if (prefs) sandboxEnv = prefs.sandbox_mode !== false;
      return {
        user: session.user,
        profile: profileRes.data || { id: uid, full_name: "", email: session.user.email, avatar_url: null, job_title: null },
        member: { role: member.role, title: member.display_title, merchant: member.merchants },
        canManage: KEY_ROLES.includes(member.role),
        prefs,
      };
    })();
    ctxPromise.catch(() => { ctxPromise = null; });
  }
  return ctxPromise;
}

const env = () => (sandboxEnv ? "test" : "live");

/** Calls the deployed `dashboard` Edge Function for the active merchant. */
async function dashboardFn(path, body, method = "POST") {
  const ctx = await memberContext();
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${SUPABASE_URL}/functions/v1/dashboard/merchants/${ctx.member.merchant.id}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token ?? ""}` },
    body: method === "GET" ? undefined : JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data?.error?.code;
    let message = data?.error?.message || `The request failed (${res.status}). Please try again.`;
    if (code === "live_mode_disabled" || code === "merchant_inactive") message += " Switch on Sandbox Mode to work with test credentials.";
    if (res.status === 403 && code === "forbidden") message = "Your role can't do this. Ask an owner, admin or developer on your team.";
    throw Object.assign(new Error(message), { code, status: res.status });
  }
  return data;
}

function requireManager(ctx) {
  if (!ctx.canManage) throw new Error("Only owners, admins and developers can manage API credentials.");
}

/* ------------------------------------------------------------------ helpers */

function userDTO(ctx) {
  const p = ctx.profile;
  return {
    id: p.id,
    full_name: p.full_name || (p.email || "").split("@")[0],
    email: p.email,
    role: ctx.member.role,
    role_label: p.job_title || ROLE_LABEL[ctx.member.role] || ctx.member.role,
    avatar_url: p.avatar_url,
    organization: { id: ctx.member.merchant.id, name: ctx.member.merchant.business_name },
  };
}

function prefsDTO(row) {
  return {
    sandbox_mode: row ? row.sandbox_mode !== false : true,
    default_code_language: (row && row.default_code_language) || "curl",
    default_usage_range: (row && row.default_usage_range) || "30d",
  };
}

const RANGE_DAYS = { "7d": 7, "30d": 30, "90d": 90 };
const isoDay = (d) => d.toISOString().slice(0, 10);

async function usageRows(range) {
  const ctx = await memberContext();
  const days = RANGE_DAYS[range] || 30;
  const start = new Date(); start.setUTCDate(start.getUTCDate() - (days - 1));
  const data = must(await supabase.from("api_usage_daily")
    .select("usage_date, total_requests, successful_requests, client_errors, server_errors, total_latency_ms")
    .eq("merchant_id", ctx.member.merchant.id).eq("environment", env()).gte("usage_date", isoDay(start)).order("usage_date"));
  return { rows: data || [], days, start };
}

const round2 = (n) => Math.round(n * 100) / 100;

/* Minimal markdown → the block list DocsView renders ({h}|{p}|{ul}|{code}|{table}). */
function markdownToBlocks(md) {
  const blocks = [];
  const lines = String(md || "").replace(/\r/g, "").split("\n");
  const clean = (s) => s.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim();
  let para = [];
  const flush = () => { if (para.length) { blocks.push({ p: clean(para.join(" ")) }); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      flush();
      const code = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) code.push(lines[i]);
      blocks.push({ code: code.join("\n") });
    } else if (/^#{1,6}\s/.test(line)) {
      flush(); blocks.push({ h: clean(line.replace(/^#+\s*/, "")) });
    } else if (/^\s*\|/.test(line)) {
      flush();
      const rows = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]); i++) {
        if (/^\s*\|[\s|:-]+\|\s*$/.test(lines[i])) continue;   // separator row
        rows.push(lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => clean(c)));
      }
      i--;
      if (rows.length) blocks.push({ table: { head: rows[0], rows: rows.slice(1) } });
    } else if (/^\s*[-*]\s+/.test(line)) {
      flush();
      const items = [];
      for (; i < lines.length && /^\s*[-*]\s+/.test(lines[i]); i++) items.push(clean(lines[i].replace(/^\s*[-*]\s+/, "")));
      i--;
      blocks.push({ ul: items });
    } else if (!line.trim()) {
      flush();
    } else {
      para.push(line.trim());
    }
  }
  flush();
  return blocks;
}

const endpointSlug = (operationId) => operationId.replace(/\./g, "-");

let docsCache = null;
/** Loads categories, articles and endpoints once; corrects outdated draft-API content. */
function loadDocs() {
  if (!docsCache) {
    docsCache = (async () => {
      const [cats, arts, eps] = await Promise.all([
        supabase.from("doc_categories").select("id, slug, name, position").order("position"),
        supabase.from("doc_articles").select("id, category_id, slug, title, summary, body_markdown, kind")
          .eq("is_published", true).order("id"),
        supabase.from("api_endpoints").select("id, operation_id, method, path, summary, description, category_id, is_deprecated").order("id"),
      ]);
      const categories = must(cats) || [];
      const catName = (id) => (categories.find((c) => c.id === id) || {}).name || "Reference";
      const paymentsCat = categories.find((c) => c.slug === "payments");
      const docs = [];
      (must(arts) || []).forEach((a) => {
        const body = !a.body_markdown || isOutdated(a.body_markdown) ? (DOC_BODIES[a.slug] || a.body_markdown || a.summary || "") : a.body_markdown;
        docs.push({ slug: a.slug, category: catName(a.category_id), kind: a.kind, title: a.title, summary: a.summary || "", markdown: body });
      });
      const seen = new Set();
      (must(eps) || []).filter((e) => !e.is_deprecated).forEach((e) => {
        seen.add(e.operation_id);
        const ref = ENDPOINTS[e.operation_id];
        const outdated = ref && (ref.path !== e.path || isOutdated(e.description));
        docs.push({
          slug: endpointSlug(e.operation_id), category: catName(e.category_id), kind: "endpoint",
          method: outdated ? ref.method : e.method, path: outdated ? ref.path : e.path,
          title: outdated ? ref.summary : e.summary, summary: outdated ? ref.summary : e.summary,
          markdown: ref ? endpointMarkdown(e.operation_id) : (e.description || ""),
        });
      });
      // Endpoints the API serves that the catalogue doesn't list yet.
      Object.keys(ENDPOINTS).filter((op) => !seen.has(op)).forEach((op) => {
        const ref = ENDPOINTS[op];
        docs.push({
          slug: endpointSlug(op), category: paymentsCat ? paymentsCat.name : "Payments", kind: "endpoint",
          method: ref.method, path: ref.path, title: ref.summary, summary: ref.summary, markdown: endpointMarkdown(op),
        });
      });
      const order = categories.map((c) => c.name);
      docs.sort((a, b) => (order.indexOf(a.category) + 1 || 99) - (order.indexOf(b.category) + 1 || 99));
      const used = new Set(docs.map((d) => d.category));
      return { categories: order.concat(used.has("Reference") ? ["Reference"] : []), docs };
    })();
    docsCache.catch(() => { docsCache = null; });
  }
  return docsCache;
}

function docSummary(d) {
  return { slug: d.slug, category: d.category, kind: d.kind, method: d.method, path: d.path, title: d.title, summary: d.summary };
}

/* Webhook deliveries use the database's statuses; the UI shows delivered/failed. */
function deliveryDTO(d) {
  return {
    id: d.id, event_type: d.event_type,
    status: d.status === "succeeded" ? "delivered" : d.status === "pending" || d.status === "retrying" ? "pending" : "failed",
    response_status: d.response_status, duration_ms: d.duration_ms, created_at: d.created_at,
  };
}

async function webhookSecretStatus(environment) {
  try {
    return await dashboardFn(`/webhook-secret?environment=${environment}`, null, "GET");
  } catch (e) {
    return { exists: false, error: e.message };
  }
}

async function onboardingList(ctx) {
  const [steps, progress] = await Promise.all([
    supabase.from("onboarding_steps").select("id, step_key, position, title, description").eq("is_active", true).order("position"),
    supabase.from("user_onboarding_progress").select("step_id, completed_at").eq("profile_id", ctx.profile.id),
  ]);
  const done = new Set((must(progress) || []).map((p) => p.step_id));
  return (must(steps) || []).map((s) => ({
    id: s.id, step_key: s.step_key, position: s.position, title: s.title, description: s.description, completed: done.has(s.id),
  }));
}

function linkFor(url, category) {
  const s = String(url || "") + " " + String(category || "");
  if (/webhook/i.test(s)) return "webhooks";
  if (/key|security/i.test(s)) return "keys";
  if (/support|ticket/i.test(s)) return "support";
  if (/doc/i.test(s)) return "docs";
  return null;
}

/* ------------------------------------------------------------------ api */

export const api = {
  /* ---------- session & user ---------- */

  /** Signs out of Supabase Auth on this device; the auth gate shows the sign-in form. */
  signOut: async function () {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    resetContext();
    return { signed_in: false };
  },

  /** profiles + merchant_members + merchants */
  getCurrentUser: async function () {
    return userDTO(await memberContext());
  },

  /** profiles.full_name, profiles.job_title; email changes go through Supabase Auth (confirmation email). */
  updateCurrentUser: async function (patch) {
    const ctx = await memberContext();
    const fullName = (patch.full_name || "").trim();
    const email = (patch.email || "").trim().toLowerCase();
    if (!fullName) return fail("Name is required");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Enter a valid email address");
    const row = must(await supabase.from("profiles")
      .update({ full_name: fullName, job_title: (patch.role_label || "").trim() || null })
      .eq("id", ctx.profile.id).select("id, full_name, email, avatar_url, job_title").single());
    ctx.profile = row;
    if (email !== String(ctx.profile.email || "").toLowerCase()) {
      const { error } = await supabase.auth.updateUser({ email });
      if (error) throw new Error(error.message);
      throw new Error("Name saved. Check " + email + " to confirm the new email address.");
    }
    return userDTO(ctx);
  },

  /** user_preferences */
  getPreferences: async function () {
    const ctx = await memberContext();
    const row = must(await supabase.from("user_preferences").select("*").eq("profile_id", ctx.profile.id).maybeSingle());
    const p = prefsDTO(row);
    sandboxEnv = p.sandbox_mode;
    return p;
  },

  /** user_preferences (upsert) */
  updatePreferences: async function (patch) {
    const ctx = await memberContext();
    const allowed = {};
    ["sandbox_mode", "default_code_language", "default_usage_range"].forEach((k) => { if (patch[k] !== undefined) allowed[k] = patch[k]; });
    if (allowed.sandbox_mode !== undefined) sandboxEnv = !!allowed.sandbox_mode;
    const row = must(await supabase.from("user_preferences")
      .upsert({ profile_id: ctx.profile.id, ...allowed, updated_at: new Date().toISOString() }, { onConflict: "profile_id" })
      .select("*").single());
    ctx.prefs = row;
    return prefsDTO(row);
  },

  /* ---------- API keys ---------- */

  /**
   * api_keys (active). Publishable keys are stored in full; secret keys only as a
   * hash, so `token` holds a secret key only right after it was generated here.
   */
  getApiKeys: async function () {
    const ctx = await memberContext();
    if (!ctx.canManage) return [];
    const data = must(await supabase.from("api_keys")
      .select("id, name, environment, key_type, key_prefix, last_four, status, last_used_at, created_at, publishable_key")
      .eq("merchant_id", ctx.member.merchant.id).eq("status", "active")
      .order("environment", { ascending: false }).order("key_type", { ascending: false }));
    return (data || []).map((k) => {
      const fresh = freshSecrets[k.environment];
      const token = k.key_type === "publishable" ? k.publishable_key : fresh && fresh.id === k.id ? fresh.token : null;
      return {
        id: k.id, name: k.name, environment: k.environment, key_type: k.key_type, status: k.status,
        key_prefix: k.key_prefix, last_four: k.last_four, token,
        last_used_at: k.last_used_at, created_at: k.created_at,
      };
    });
  },

  /** POST dashboard/keys: issues a new key pair for the environment and revokes the old one. */
  createApiKeys: async function (environment) {
    const ctx = await memberContext();
    requireManager(ctx);
    const res = await dashboardFn("/keys", { environment });
    const secret = (res.key_ids || []).find((k) => k.key_type === "secret");
    if (secret && res.secret_key) freshSecrets[environment] = { id: secret.id, token: res.secret_key };
    return api.getApiKeys();
  },

  /** Rolling one key re-issues the whole pair for its environment (secret shown once). */
  rollApiKey: async function (id) {
    const keys = await api.getApiKeys();
    const k = keys.find((x) => x.id === id);
    if (!k) return fail("Key not found");
    return api.createApiKeys(k.environment);
  },

  /* ---------- usage ---------- */

  /** api_usage_daily totals for the range (current environment) */
  getUsageSummary: async function (range) {
    const { rows } = await usageRows(range);
    const sum = (f) => rows.reduce((n, r) => n + Number(r[f] || 0), 0);
    const total = sum("total_requests");
    if (!total) return { total_requests: 0, success_rate: null, avg_response_ms: null, error_rate: null };
    return {
      total_requests: total,
      success_rate: round2((sum("successful_requests") / total) * 100),
      avg_response_ms: Math.round(sum("total_latency_ms") / total),
      error_rate: round2(((sum("client_errors") + sum("server_errors")) / total) * 100),
    };
  },

  /** api_usage_daily, one row per day (missing days are zero) */
  getUsageDaily: async function (range) {
    const { rows, days, start } = await usageRows(range);
    const byDay = new Map(rows.map((r) => [r.usage_date, Number(r.total_requests || 0)]));
    const out = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(start); d.setUTCDate(start.getUTCDate() + i);
      const key = isoDay(d);
      out.push({ usage_date: key, total_requests: byDay.get(key) || 0 });
    }
    return out;
  },

  /** system_services (public) + service_uptime_daily */
  getServiceStatus: async function () {
    const since = new Date(); since.setUTCDate(since.getUTCDate() - 30);
    const [services, uptime] = await Promise.all([
      supabase.from("system_services").select("id, code, name, status").eq("is_public", true).order("display_order"),
      supabase.from("service_uptime_daily").select("uptime_percent").gte("day", isoDay(since)),
    ]);
    const up = must(uptime) || [];
    return {
      services: (must(services) || []).map((s) => ({ id: s.id, name: s.name, slug: s.code, current_status: s.status })),
      uptime_30d: up.length ? round2(up.reduce((n, r) => n + Number(r.uptime_percent), 0) / up.length) : null,
    };
  },

  /* ---------- onboarding & notifications ---------- */

  /** onboarding_steps + user_onboarding_progress */
  getOnboarding: async function () {
    return onboardingList(await memberContext());
  },

  /** user_onboarding_progress (insert) */
  completeOnboardingStep: async function (stepKey) {
    const ctx = await memberContext();
    const list = await onboardingList(ctx);
    const step = list.find((s) => s.step_key === stepKey);
    if (step && !step.completed) {
      const { error } = await supabase.from("user_onboarding_progress")
        .upsert({ profile_id: ctx.profile.id, step_id: step.id }, { onConflict: "profile_id,step_id", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
      step.completed = true;
    }
    return list;
  },

  /** notifications for this user/merchant, plus live alerts about keys and failing webhooks */
  getNotifications: async function () {
    const ctx = await memberContext();
    const merchantId = ctx.member.merchant.id;
    const readIds = new Set(readLocal(READ_KEY, []));
    const [notes, endpoints, keys] = await Promise.all([
      supabase.from("notifications").select("id, level, category, title, body, link_url, read_at, created_at, audience, merchant_id, recipient_profile_id")
        .or(`recipient_profile_id.eq.${ctx.profile.id},merchant_id.eq.${merchantId}`)
        .order("created_at", { ascending: false }).limit(30),
      ctx.canManage
        ? supabase.from("webhook_endpoints").select("id, url, environment, consecutive_failures, status, updated_at")
          .eq("merchant_id", merchantId).eq("status", "enabled").gt("consecutive_failures", 0)
        : Promise.resolve({ data: [] }),
      ctx.canManage
        ? supabase.from("api_keys").select("id", { count: "exact", head: true }).eq("merchant_id", merchantId).eq("status", "active")
        : Promise.resolve({ count: null }),
    ]);
    const list = (must(notes) || []).map((n) => ({
      id: n.id, type: n.level === "error" ? "warning" : n.level, title: n.title, body: n.body || "",
      link: linkFor(n.link_url, n.category), is_read: !!n.read_at, created_at: n.created_at,
    }));
    (endpoints.data || []).forEach((w) => {
      const id = `webhook-failing:${w.id}:${w.consecutive_failures}`;
      list.push({ id, type: "warning", title: "Webhook delivery failing", body: `${w.url} (${w.environment}) has failed ${w.consecutive_failures} time(s) in a row.`, link: "webhooks", is_read: readIds.has(id), created_at: w.updated_at });
    });
    if (ctx.canManage && keys.count === 0) {
      const id = "no-api-keys";
      list.push({ id, type: "info", title: "Generate your API keys", body: "You don't have any active API keys yet. Create test keys to start integrating.", link: "keys", is_read: readIds.has(id), created_at: new Date().toISOString() });
    }
    return list.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  },

  /** notifications.read_at (derived alerts are remembered on this device) */
  markNotificationRead: async function (id) {
    if (/^[0-9a-f-]{36}$/i.test(id)) {
      const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
      if (error) throw new Error(error.message);
    } else {
      writeLocal(READ_KEY, Array.from(new Set(readLocal(READ_KEY, []).concat(id))).slice(-200));
    }
    return api.getNotifications();
  },

  /** notifications.read_at for every unread item */
  markAllNotificationsRead: async function () {
    const list = await api.getNotifications();
    const unread = list.filter((n) => !n.is_read);
    const dbIds = unread.filter((n) => /^[0-9a-f-]{36}$/i.test(n.id)).map((n) => n.id);
    if (dbIds.length) {
      const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).in("id", dbIds);
      if (error) throw new Error(error.message);
    }
    const local = unread.filter((n) => !dbIds.includes(n.id)).map((n) => n.id);
    if (local.length) writeLocal(READ_KEY, Array.from(new Set(readLocal(READ_KEY, []).concat(local))).slice(-200));
    return api.getNotifications();
  },

  /* ---------- docs & search ---------- */

  /** doc_articles + api_endpoints, matched on title, path and summary */
  search: async function (q) {
    const needle = (q || "").trim().toLowerCase();
    if (!needle) return [];
    const { docs } = await loadDocs();
    return docs.filter((d) => (d.title + " " + (d.path || "") + " " + d.summary + " " + (d.method || "") + " " + d.markdown).toLowerCase().includes(needle))
      .slice(0, 8)
      .map((d) => ({ kind: d.kind, method: d.method, title: d.title, path: d.path || d.summary, slug: d.slug }));
  },

  /** doc_categories + doc_articles + api_endpoints (titles only) */
  listDocs: async function () {
    const { categories, docs } = await loadDocs();
    return { categories, articles: docs.map(docSummary) };
  },

  /** One article or endpoint page */
  getDoc: async function (slug) {
    const { docs } = await loadDocs();
    const d = docs.find((x) => x.slug === slug);
    if (!d) return fail("Article not found");
    return { ...docSummary(d), blocks: markdownToBlocks(d.markdown) };
  },

  /** code_samples for payments.create (draft-API samples are replaced with the real request) */
  getCodeSamples: async function () {
    const ep = must(await supabase.from("api_endpoints").select("id").eq("operation_id", "payments.create").maybeSingle());
    const rows = ep ? must(await supabase.from("code_samples").select("language, code").eq("endpoint_id", ep.id)) || [] : [];
    const out = { ...CODE_SAMPLES };
    rows.forEach((r) => { if (r.code && !isOutdated(r.code)) out[r.language] = r.code; });
    return out;
  },

  /** sdk_libraries */
  getSdkLibraries: async function () {
    const data = must(await supabase.from("sdk_libraries")
      .select("language, display_name, package_name, latest_version, install_command, repository_url, docs_url, is_official")
      .order("id"));
    return data || [];
  },

  /** tutorials (featured) + the step-by-step walkthrough for the deployed API */
  getTutorial: async function () {
    const t = must(await supabase.from("tutorials").select("title, description, video_url")
      .eq("is_published", true).order("is_featured", { ascending: false }).order("position").limit(1).maybeSingle());
    const video = t && t.video_url && !/example\.(com|org|net)/i.test(t.video_url) ? t.video_url : null;
    return {
      title: (t && t.title) || "Accept your first payment",
      description: (t && t.description) || "Create keys, send a sandbox payment and handle the webhook.",
      video_url: video,
      chapters: TUTORIAL_CHAPTERS,
    };
  },

  /** POST dashboard/payments: creates a real test-mode payment (logged like any API payment). */
  runSandboxRequest: async function () {
    const origin = window.location.origin;
    const base = /^https:\/\//.test(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ? origin : SUPABASE_URL;
    const started = performance.now();
    const res = await dashboardFn("/payments", {
      environment: "test",
      amount: 10,
      order_id: "sandbox_" + Date.now().toString(36),
      description: "Developer portal sandbox request",
      success_url: base + "/?sandbox=success",
      cancel_url: base + "/?sandbox=cancel",
    });
    return {
      status: res.idempotent_replay ? 200 : 201,
      latency_ms: Math.round(performance.now() - started),
      body: { id: res.payment_id, status: res.status, checkout_url: res.checkout_url },
    };
  },

  /* ---------- webhooks ---------- */

  /** webhook_endpoints + latest webhook_deliveries + signing-secret status per environment */
  getWebhooks: async function () {
    const ctx = await memberContext();
    requireManager(ctx);
    const endpoints = must(await supabase.from("webhook_endpoints")
      .select("id, environment, url, description, enabled_events, status, consecutive_failures, disabled_reason, created_at")
      .eq("merchant_id", ctx.member.merchant.id).order("created_at", { ascending: false })) || [];
    const ids = endpoints.map((e) => e.id);
    const deliveries = ids.length
      ? must(await supabase.from("webhook_deliveries")
        .select("id, webhook_endpoint_id, event_type, status, response_status, duration_ms, created_at")
        .in("webhook_endpoint_id", ids).order("created_at", { ascending: false }).limit(ids.length * 5)) || []
      : [];
    const [test, live] = await Promise.all([webhookSecretStatus("test"), webhookSecretStatus("live")]);
    return {
      event_types: WEBHOOK_EVENTS,
      secrets: { test, live },
      endpoints: endpoints.map((e) => ({
        ...e,
        enabled_events: e.enabled_events || [],
        deliveries: deliveries.filter((d) => d.webhook_endpoint_id === e.id).slice(0, 5).map(deliveryDTO),
      })),
    };
  },

  /** POST dashboard/webhook-endpoints */
  createWebhook: async function (data) {
    const url = (data.url || "").trim();
    if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(url)) return fail("Enter a valid http(s) URL");
    if (!data.enabled_events || !data.enabled_events.length) return fail("Choose at least one event");
    const ctx = await memberContext();
    requireManager(ctx);
    const dup = must(await supabase.from("webhook_endpoints").select("id").eq("merchant_id", ctx.member.merchant.id)
      .eq("environment", data.environment).eq("url", url).limit(1));
    if (dup && dup.length) return fail("That URL is already registered for this environment");
    return dashboardFn("/webhook-endpoints", {
      environment: data.environment, url, description: (data.description || "").trim() || undefined, events: data.enabled_events,
    });
  },

  /** POST dashboard/webhook-endpoints/:id: endpoints are disabled/enabled rather than deleted, keeping delivery history. */
  setWebhookStatus: async function (id, status) {
    return dashboardFn(`/webhook-endpoints/${id}`, { status });
  },

  /** POST dashboard/webhook-secret/reveal: the environment's signing secret (audited) */
  revealWebhookSecret: async function (environment) {
    const res = await dashboardFn("/webhook-secret/reveal", { environment });
    return res.secret;
  },

  /** POST dashboard/webhook-secret: rotates the environment's signing secret (returned once) */
  rotateWebhookSecret: async function (environment) {
    const res = await dashboardFn("/webhook-secret", { environment });
    return res.secret;
  },

  /** POST dashboard/webhooks/test: sends a signed webhook.test event to this endpoint from the server */
  sendTestWebhook: async function (endpoint) {
    const res = await dashboardFn("/webhooks/test", { environment: endpoint.environment, url: endpoint.url });
    const r = (res.results || [])[0] || {};
    return {
      delivery: {
        id: res.event_id, event_type: "webhook.test", status: r.delivered ? "delivered" : "failed",
        response_status: r.response_status ?? null, duration_ms: r.duration_ms ?? null, error: r.error || null,
      },
      endpoint,
    };
  },

  /* ---------- support ---------- */

  /** support_tickets + support_ticket_messages */
  getSupportTickets: async function () {
    const ctx = await memberContext();
    const tickets = must(await supabase.from("support_tickets")
      .select("id, public_id, subject, category, priority, status, related_request_id, created_at, opened_by")
      .eq("merchant_id", ctx.member.merchant.id).order("created_at", { ascending: false }).limit(50)) || [];
    const ids = tickets.map((t) => t.id);
    const msgs = ids.length
      ? must(await supabase.from("support_ticket_messages")
        .select("id, ticket_id, author_type, author_name, author_profile_id, is_staff, body, created_at")
        .in("ticket_id", ids).order("created_at")) || []
      : [];
    return tickets.map((t) => ({
      ...t,
      status: t.status === "closed" || t.status === "resolved" ? "closed" : "open",
      messages: msgs.filter((m) => m.ticket_id === t.id).map((m) => ({
        author: m.author_name || (m.is_staff ? "Purpose Gateway Support" : m.author_profile_id === ctx.profile.id ? ctx.profile.full_name || "You" : "Teammate"),
        is_staff: !!m.is_staff, body: m.body, created_at: m.created_at,
      })),
    }));
  },

  /** support_tickets + first support_ticket_messages row */
  createSupportTicket: async function (data) {
    if (!(data.subject || "").trim()) return fail("Add a subject");
    if ((data.message || "").trim().length < 10) return fail("Describe the issue in at least 10 characters");
    const ctx = await memberContext();
    const t = must(await supabase.from("support_tickets").insert({
      merchant_id: ctx.member.merchant.id, opened_by: ctx.profile.id,
      subject: data.subject.trim().slice(0, 200), category: data.category || "integration", priority: data.priority || "normal",
      related_request_id: (data.related_request_id || "").trim().slice(0, 40) || null, status: "open",
    }).select("id, public_id").single());
    const { error } = await supabase.from("support_ticket_messages").insert({
      ticket_id: t.id, author_type: "merchant_user", author_profile_id: ctx.profile.id,
      author_name: ctx.profile.full_name || ctx.profile.email, body: data.message.trim(),
    });
    if (error) throw new Error(error.message);
    return t;
  },

  /** support_ticket_messages (insert) and re-opens the ticket */
  replySupportTicket: async function (id, body) {
    if (!(body || "").trim()) return fail("Write a message first");
    const ctx = await memberContext();
    const { error } = await supabase.from("support_ticket_messages").insert({
      ticket_id: id, author_type: "merchant_user", author_profile_id: ctx.profile.id,
      author_name: ctx.profile.full_name || ctx.profile.email, body: body.trim(),
    });
    if (error) throw new Error(error.message);
    await supabase.from("support_tickets").update({ status: "pending_support" }).eq("id", id);
    return { id };
  },

  /** support_tickets.status = resolved */
  closeSupportTicket: async function (id) {
    const now = new Date().toISOString();
    return must(await supabase.from("support_tickets").update({ status: "resolved", resolved_at: now })
      .eq("id", id).select("id, public_id").single());
  },

  /** Live updates for the dashboard (keys, webhook deliveries, notifications). */
  subscribe: function (onChange) {
    let channel = null;
    let stopped = false;
    memberContext().then((ctx) => {
      if (stopped) return;
      const filter = `merchant_id=eq.${ctx.member.merchant.id}`;
      channel = supabase.channel("developer-portal-" + ctx.member.merchant.id)
        .on("postgres_changes", { event: "*", schema: "public", table: "webhook_endpoints", filter }, () => onChange("webhooks"))
        .on("postgres_changes", { event: "*", schema: "public", table: "api_usage_daily", filter }, () => onChange("usage"))
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, () => onChange("notifications"))
        .subscribe();
    }).catch(() => { /* not signed in: the gate handles it */ });
    return () => { stopped = true; if (channel) supabase.removeChannel(channel); };
  },
};
