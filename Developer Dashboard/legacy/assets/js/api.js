/**
 * PGApi — the single data-access layer for the UI.
 *
 * Every function returns a Promise. While USE_MOCK is true they run against a
 * local store seeded from assets/js/mock-data.js and saved to localStorage, so
 * every change (keys, webhooks, tickets, preferences…) survives a reload.
 * When the backend is ready, set USE_MOCK = false: each function already names
 * its REST endpoint (see also database/README.md, "UI → data mapping").
 */
(function () {
  "use strict";

  var USE_MOCK = true;                       // flip to false once the backend exists
  var API_BASE = "/api";                     // e.g. https://api.purposegateway.com
  var STORE_KEY = "pg_portal_state_v1";
  var M = window.PG_MOCK;

  // Parts of the store the user can change; these are persisted.
  var PERSISTED = ["current_user", "session", "user_preferences", "api_keys", "onboarding", "notifications", "webhooks", "support_tickets"];

  (function loadStore() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch (e) { /* storage unavailable or corrupt */ }
    if (!saved) return;
    PERSISTED.forEach(function (k) { if (saved[k] !== undefined) M[k] = saved[k]; });
    M.user_preferences = Object.assign({ sandbox_mode: true, default_code_language: "curl", default_usage_range: "30d" }, M.user_preferences);
  })();

  function save() {
    try {
      var out = {};
      PERSISTED.forEach(function (k) { out[k] = M[k]; });
      localStorage.setItem(STORE_KEY, JSON.stringify(out));
    } catch (e) { /* private mode / quota: keep working in memory */ }
  }

  function delay(value, ms) {
    return new Promise(function (resolve) {
      setTimeout(function () { resolve(value === undefined ? null : JSON.parse(JSON.stringify(value))); }, ms || 220);
    });
  }

  function fail(message) { return Promise.reject(new Error(message)); }

  function randomId(len) {
    var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
    var bytes = new Uint8Array(len), out = "";
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    for (var i = 0; i < len; i++) out += chars[bytes[i] % chars.length];
    return out;
  }

  function nowIso() { return new Date().toISOString(); }
  function find(list, id) { return list.filter(function (x) { return x.id === id; })[0]; }

  function http(method, path, body) {
    return fetch(API_BASE + path, {
      method: method,
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      if (!res.ok) throw new Error(method + " " + path + " → " + res.status);
      return res.status === 204 ? null : res.json();
    });
  }

  function docSummary(d) {
    return { slug: d.slug, category: d.category, kind: d.kind, method: d.method, path: d.path, title: d.title, summary: d.summary };
  }

  function markStep(stepKey) {
    M.onboarding.forEach(function (s) { if (s.step_key === stepKey) s.completed = true; });
  }

  window.PGApi = {
    /* ---------- session & user ---------- */

    /** GET /session */
    getSession: function () {
      return USE_MOCK ? delay(M.session, 40) : http("GET", "/session");
    },

    /** POST /session — re-opens the dashboard session */
    signIn: function () {
      if (!USE_MOCK) return http("POST", "/session");
      M.session = { signed_in: true };
      save();
      return delay(M.session, 300);
    },

    /** DELETE /session — user_sessions.revoked_at */
    signOut: function () {
      if (!USE_MOCK) return http("DELETE", "/session");
      M.session = { signed_in: false };
      save();
      return delay(M.session, 300);
    },

    /** GET /me — users, organization_members, organizations */
    getCurrentUser: function () {
      return USE_MOCK ? delay(M.current_user, 120) : http("GET", "/me");
    },

    /** PATCH /me — users.full_name, users.email, users.job_title */
    updateCurrentUser: function (patch) {
      if (!USE_MOCK) return http("PATCH", "/me", patch);
      if (!patch.full_name || !patch.full_name.trim()) return fail("Name is required");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patch.email || "")) return fail("Enter a valid email address");
      M.current_user.full_name = patch.full_name.trim();
      M.current_user.email = patch.email.trim();
      M.current_user.role_label = (patch.role_label || "").trim() || M.current_user.role_label;
      save();
      return delay(M.current_user, 250);
    },

    /** GET /me/preferences — user_preferences */
    getPreferences: function () {
      return USE_MOCK ? delay(M.user_preferences, 80) : http("GET", "/me/preferences");
    },

    /** PATCH /me/preferences — user_preferences */
    updatePreferences: function (patch) {
      if (!USE_MOCK) return http("PATCH", "/me/preferences", patch);
      Object.assign(M.user_preferences, patch);
      save();
      return delay(M.user_preferences, 80);
    },

    /** Local only: wipe every saved change and go back to the seed data. */
    resetDemoData: function () {
      try { localStorage.removeItem(STORE_KEY); } catch (e) { /* ignore */ }
      return delay(null, 150);
    },

    /* ---------- API keys ---------- */

    /** GET /api-keys — api_keys (never returns secret material; only prefix + last_four) */
    getApiKeys: function () {
      return USE_MOCK ? delay(M.api_keys) : http("GET", "/api-keys");
    },

    /** POST /api-keys/{id}/roll — revokes the old key and issues a new one (full token returned once) */
    rollApiKey: function (id) {
      if (!USE_MOCK) return http("POST", "/api-keys/" + encodeURIComponent(id) + "/roll");
      var k = find(M.api_keys, id);
      if (!k) return fail("Key not found");
      var token = k.key_prefix + randomId(24);
      k.mock_token = token;
      k.last_four = token.slice(-4);
      k.created_at = nowIso();
      k.last_used_at = null;
      markStep("get_keys");
      save();
      return delay(k, 500);
    },

    /* ---------- usage ---------- */

    /** GET /usage/summary?range=30d — view v_api_usage_summary (over api_usage_daily) */
    getUsageSummary: function (range) {
      return USE_MOCK ? delay(M.usage_summary[range]) : http("GET", "/usage/summary?range=" + encodeURIComponent(range));
    },

    /** GET /usage/daily?range=30d — api_usage_daily */
    getUsageDaily: function (range) {
      return USE_MOCK ? delay(M.usage_daily[range]) : http("GET", "/usage/daily?range=" + encodeURIComponent(range));
    },

    /** GET /status — services, service_status_checks, service_uptime_daily */
    getServiceStatus: function () {
      return USE_MOCK
        ? delay({ services: M.services, uptime_30d: M.uptime_30d }, 160)
        : http("GET", "/status");
    },

    /* ---------- onboarding & notifications ---------- */

    /** GET /onboarding — onboarding_steps LEFT JOIN user_onboarding_progress */
    getOnboarding: function () {
      return USE_MOCK ? delay(M.onboarding) : http("GET", "/onboarding");
    },

    /** POST /onboarding/{step_key}/complete — user_onboarding_progress */
    completeOnboardingStep: function (stepKey) {
      if (!USE_MOCK) return http("POST", "/onboarding/" + encodeURIComponent(stepKey) + "/complete");
      markStep(stepKey);
      save();
      return delay(M.onboarding, 60);
    },

    /** GET /notifications — notifications */
    getNotifications: function () {
      return USE_MOCK ? delay(M.notifications) : http("GET", "/notifications");
    },

    /** POST /notifications/{id}/read — notifications.read_at */
    markNotificationRead: function (id) {
      if (!USE_MOCK) return http("POST", "/notifications/" + encodeURIComponent(id) + "/read");
      var n = find(M.notifications, id);
      if (n) n.is_read = true;
      save();
      return delay(M.notifications, 40);
    },

    /** POST /notifications/read-all — notifications.read_at */
    markAllNotificationsRead: function () {
      if (!USE_MOCK) return http("POST", "/notifications/read-all");
      M.notifications.forEach(function (n) { n.is_read = true; });
      save();
      return delay(M.notifications, 60);
    },

    /* ---------- docs & search ---------- */

    /** GET /search?q= — doc_articles + api_endpoints (full-text search) */
    search: function (q) {
      if (!USE_MOCK) return http("GET", "/search?q=" + encodeURIComponent(q));
      var needle = q.trim().toLowerCase();
      var out = !needle ? [] : M.docs.filter(function (d) {
        return (d.title + " " + (d.path || "") + " " + d.summary + " " + (d.method || "")).toLowerCase().indexOf(needle) !== -1;
      }).map(function (d) {
        return { kind: d.kind, method: d.method, title: d.title, path: d.path || d.summary, slug: d.slug };
      });
      return delay(out.slice(0, 8), 40);
    },

    /** GET /docs — doc_categories + doc_articles + api_endpoints (titles only) */
    listDocs: function () {
      if (!USE_MOCK) return http("GET", "/docs");
      return delay({ categories: M.doc_categories, articles: M.docs.map(docSummary) }, 80);
    },

    /** GET /docs/{slug} — doc_articles.body_markdown or api_endpoints */
    getDoc: function (slug) {
      if (!USE_MOCK) return http("GET", "/docs/" + encodeURIComponent(slug));
      var d = M.docs.filter(function (x) { return x.slug === slug; })[0];
      return d ? delay(d, 80) : fail("Article not found");
    },

    /** GET /code-samples?endpoint=payments.create — code_samples */
    getCodeSamples: function () {
      return USE_MOCK ? delay(M.code_samples, 60) : http("GET", "/code-samples?endpoint=payments.create");
    },

    /** GET /sdks — sdk_libraries */
    getSdkLibraries: function () {
      return USE_MOCK ? delay(M.sdk_libraries, 80) : http("GET", "/sdks");
    },

    /** GET /tutorials/featured — tutorials */
    getTutorial: function () {
      return USE_MOCK ? delay(M.tutorial, 60) : http("GET", "/tutorials/featured");
    },

    /** POST /sandbox/requests — runs the sample against the sandbox; logged in api_request_logs */
    runSandboxRequest: function (payload) {
      if (!USE_MOCK) return http("POST", "/sandbox/requests", payload);
      var test = M.api_keys.filter(function (k) { return k.environment === "test"; })[0];
      if (test) { test.last_used_at = nowIso(); save(); }
      return delay({
        status: 200,
        latency_ms: 140 + Math.floor(Math.random() * 90),
        body: { id: "pay_test_" + randomId(10), status: "pending", amount: 1000, currency: "BDT", method: "bkash" }
      }, 900);
    },

    /* ---------- webhooks ---------- */

    /** GET /webhook-endpoints — webhook_endpoints + latest webhook_deliveries */
    getWebhooks: function () {
      if (!USE_MOCK) return http("GET", "/webhook-endpoints");
      return delay({ endpoints: M.webhooks, event_types: M.webhook_event_types }, 120);
    },

    /** POST /webhook-endpoints — webhook_endpoints */
    createWebhook: function (data) {
      if (!USE_MOCK) return http("POST", "/webhook-endpoints", data);
      var url = (data.url || "").trim();
      if (!/^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(url)) return fail("Enter a valid http(s) URL");
      if (!data.enabled_events || !data.enabled_events.length) return fail("Choose at least one event");
      var dup = M.webhooks.some(function (w) { return w.url === url && w.environment === data.environment; });
      if (dup) return fail("That URL is already registered for this environment");
      var ep = {
        id: "we_" + randomId(10), environment: data.environment, url: url, description: (data.description || "").trim(),
        enabled_events: data.enabled_events, status: "enabled", consecutive_failures: 0,
        signing_secret: "whsec_" + randomId(24), created_at: nowIso(), deliveries: []
      };
      M.webhooks.unshift(ep);
      save();
      return delay(ep, 250);
    },

    /** DELETE /webhook-endpoints/{id} */
    deleteWebhook: function (id) {
      if (!USE_MOCK) return http("DELETE", "/webhook-endpoints/" + encodeURIComponent(id));
      M.webhooks = M.webhooks.filter(function (w) { return w.id !== id; });
      save();
      return delay(null, 200);
    },

    /** POST /webhook-endpoints/{id}/rotate-secret — signing_secret_encrypted */
    rotateWebhookSecret: function (id) {
      if (!USE_MOCK) return http("POST", "/webhook-endpoints/" + encodeURIComponent(id) + "/rotate-secret");
      var ep = find(M.webhooks, id);
      if (!ep) return fail("Endpoint not found");
      ep.signing_secret = "whsec_" + randomId(24);
      save();
      return delay(ep, 250);
    },

    /**
     * POST /webhook-endpoints/{id}/test — webhook_deliveries
     * Locally this really POSTs a test event to the endpoint from the browser (no-cors),
     * so the delivery succeeds only if the URL is reachable.
     */
    sendTestWebhook: function (id) {
      if (!USE_MOCK) return http("POST", "/webhook-endpoints/" + encodeURIComponent(id) + "/test");
      var ep = find(M.webhooks, id);
      if (!ep) return fail("Endpoint not found");
      var type = ep.enabled_events[0] === "*" ? "payment.succeeded" : ep.enabled_events[0];
      var event = {
        id: "evt_test_" + randomId(12), type: type, created: Math.floor(Date.now() / 1000), livemode: ep.environment === "live",
        data: { object: { id: "pay_test_" + randomId(10), amount: 1000, currency: "BDT", method: "bkash", status: type.split(".")[1] } }
      };
      var started = Date.now();
      var ctrl = "AbortController" in window ? new AbortController() : null;
      var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 10000);
      function record(ok) {
        clearTimeout(timer);
        var d = { id: "wd_" + randomId(10), event_type: type, status: ok ? "delivered" : "failed", response_status: null, duration_ms: Date.now() - started, created_at: nowIso() };
        ep.deliveries = [d].concat(ep.deliveries || []).slice(0, 5);
        ep.consecutive_failures = ok ? 0 : (ep.consecutive_failures || 0) + 1;
        save();
        return { delivery: JSON.parse(JSON.stringify(d)), endpoint: JSON.parse(JSON.stringify(ep)) };
      }
      return fetch(ep.url, { method: "POST", mode: "no-cors", body: JSON.stringify(event), signal: ctrl ? ctrl.signal : undefined })
        .then(function () { return record(true); }, function () { return record(false); });
    },

    /* ---------- support ---------- */

    /** GET /support/tickets — support_tickets + support_ticket_messages */
    getSupportTickets: function () {
      return USE_MOCK ? delay(M.support_tickets, 120) : http("GET", "/support/tickets");
    },

    /** POST /support/tickets */
    createSupportTicket: function (data) {
      if (!USE_MOCK) return http("POST", "/support/tickets", data);
      if (!(data.subject || "").trim()) return fail("Add a subject");
      if ((data.message || "").trim().length < 10) return fail("Describe the issue in at least 10 characters");
      var created = nowIso();
      var t = {
        id: "st_" + randomId(10), public_id: "PG-" + (10234 + M.support_tickets.length),
        subject: data.subject.trim(), category: data.category || "integration", priority: data.priority || "normal",
        related_request_id: (data.related_request_id || "").trim() || null, status: "open", created_at: created,
        messages: [
          { author: M.current_user.full_name, is_staff: false, body: data.message.trim(), created_at: created },
          { author: "Purpose Gateway Support", is_staff: true, body: "Thanks — we've received your request and a developer-support engineer will reply here, usually within 4 business hours.", created_at: created }
        ]
      };
      M.support_tickets.unshift(t);
      save();
      return delay(t, 350);
    },

    /** POST /support/tickets/{id}/messages */
    replySupportTicket: function (id, body) {
      if (!USE_MOCK) return http("POST", "/support/tickets/" + encodeURIComponent(id) + "/messages", { body: body });
      var t = find(M.support_tickets, id);
      if (!t) return fail("Ticket not found");
      if (!(body || "").trim()) return fail("Write a message first");
      t.messages.push({ author: M.current_user.full_name, is_staff: false, body: body.trim(), created_at: nowIso() });
      t.status = "open";
      save();
      return delay(t, 250);
    },

    /** POST /support/tickets/{id}/close */
    closeSupportTicket: function (id) {
      if (!USE_MOCK) return http("POST", "/support/tickets/" + encodeURIComponent(id) + "/close");
      var t = find(M.support_tickets, id);
      if (!t) return fail("Ticket not found");
      t.status = "closed";
      save();
      return delay(t, 200);
    }
  };
})();
