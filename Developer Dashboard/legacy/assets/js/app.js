/* Purpose Gateway — Developer Portal UI */
(function () {
  "use strict";

  var api = window.PGApi;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var state = {
    sandbox: true,
    lang: "curl",
    keys: [],
    samples: {},
    usageRows: [],
    activeIndex: null,
    steps: []
  };

  /* ---------------- helpers ---------------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function fmtCompact(n) {
    if (n >= 1e6) return trimZeros((n / 1e6).toFixed(n >= 1e7 ? 1 : 2)) + "M";
    if (n >= 1e3) return trimZeros((n / 1e3).toFixed(1)) + "K";
    return String(n);
  }
  function trimZeros(s) { return s.replace(/\.0+$|(\.\d*?)0+$/, "$1"); }

  function fmtMs(ms) { return ms >= 1000 ? trimZeros((ms / 1000).toFixed(1)) + "s" : ms + "ms"; }

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fmtDay(iso) { var d = new Date(iso + "T00:00:00Z"); return MONTHS[d.getUTCMonth()] + " " + d.getUTCDate(); }

  function timeAgo(iso) {
    var s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    return Math.floor(s / 86400) + "d ago";
  }

  function svgIcon(id, cls) { return '<svg class="icon ' + (cls || "") + '"><use href="#' + id + '"/></svg>'; }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? resolve() : reject(); } catch (e) { reject(e); }
      document.body.removeChild(ta);
    });
  }

  function toast(msg, type) {
    var el = document.createElement("div");
    el.className = "toast" + (type === "error" ? " toast--error" : "");
    el.innerHTML = svgIcon(type === "error" ? "i-alert" : "i-check", "icon--sm") + "<span>" + esc(msg) + "</span>";
    $("#toasts").appendChild(el);
    setTimeout(function () {
      el.classList.add("is-leaving");
      el.addEventListener("animationend", function () { el.remove(); });
    }, 2800);
  }

  /* ---------------- user ---------------- */
  function renderUser(u) {
    var initials = u.full_name.split(/\s+/).map(function (p) { return p[0]; }).slice(0, 2).join("").toUpperCase();
    $("#profileName").textContent = u.full_name;
    $("#profileRole").textContent = u.role_label;
    $("#profileAvatar").textContent = initials;
    $("#topAvatar").textContent = u.full_name.charAt(0).toUpperCase();
    $("#topAvatar").setAttribute("title", u.full_name);
  }

  /* ---------------- API keys ---------------- */
  var KEY_ICON =
    '<svg class="key__icon" viewBox="0 0 24 28" aria-hidden="true"><path fill="#3b5bfd" d="M5 1h10l7 7v16a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z"/>' +
    '<path fill="#93a8ff" d="M15 1v5a2 2 0 0 0 2 2h5z"/><path d="M7 15h10M7 20h7" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/></svg>';

  function keyBadge(k) {
    return k.status !== "active"
      ? '<span class="badge badge--revoked">' + esc(k.status) + "</span>"
      : k.environment === "live"
        ? '<span class="badge badge--active"><span class="dot dot--green"></span>Active</span>'
        : '<span class="badge badge--test">Test Mode</span>';
  }

  function renderKeys(keys) {
    state.keys = keys;
    $("#keyList").innerHTML = keys.map(function (k) {
      return (
        '<div class="key" data-key-id="' + esc(k.id) + '">' + KEY_ICON +
        '<div class="key__body"><div class="key__top"><span class="key__name">' + esc(k.name) + "</span>" + keyBadge(k) + "</div>" +
        '<div class="key__value" title="Ends in ' + esc(k.last_four) + '">' + esc(k.key_prefix) + "••••••••••••••••</div></div>" +
        '<div class="key__actions"><button class="key__btn" data-copy-key="' + esc(k.id) + '" aria-label="Copy ' + esc(k.name) + '">' + svgIcon("i-copy", "icon--sm") + "</button></div>" +
        "</div>"
      );
    }).join("");
  }

  function keyFor(env) {
    return state.keys.filter(function (k) { return k.environment === env; })[0];
  }

  /* ---------------- usage ---------------- */
  function renderStats(s) {
    $('[data-stat="total"]').textContent = fmtCompact(s.total_requests);
    $('[data-stat="success"]').textContent = s.success_rate + "%";
    $('[data-stat="latency"]').textContent = fmtMs(s.avg_response_ms);
    $('[data-stat="error"]').textContent = s.error_rate + "%";
  }

  function niceStep(raw) {
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var steps = [1, 2, 2.5, 5, 10];
    for (var i = 0; i < steps.length; i++) if (steps[i] * mag >= raw) return steps[i] * mag;
    return 10 * mag;
  }

  function smoothPath(pts) {
    if (pts.length < 2) return "";
    var d = "M" + pts[0][0] + "," + pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += "C" + c1x.toFixed(1) + "," + c1y.toFixed(1) + " " + c2x.toFixed(1) + "," + c2y.toFixed(1) + " " + p2[0].toFixed(1) + "," + p2[1].toFixed(1);
    }
    return d;
  }

  var chartGeom = null;

  function renderChart() {
    var rows = state.usageRows;
    var el = $("#usageChart");
    var w = el.clientWidth, h = el.clientHeight;
    if (!rows.length || !w) return;

    var pad = { l: 44, r: 14, t: 14, b: 28 };
    var iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
    var vals = rows.map(function (r) { return r.total_requests; });
    var step = niceStep(Math.max.apply(null, vals) / 3);
    var yMax = step * 3;
    var n = rows.length;

    var pts = vals.map(function (v, i) {
      return [pad.l + (n === 1 ? iw / 2 : (i * iw) / (n - 1)), pad.t + ih - (v / yMax) * ih];
    });
    var line = smoothPath(pts);
    var area = line + "L" + pts[n - 1][0] + "," + (pad.t + ih) + "L" + pts[0][0] + "," + (pad.t + ih) + "Z";

    var grid = "", yLabels = "";
    for (var g = 0; g <= 3; g++) {
      var y = pad.t + ih - (g / 3) * ih;
      grid += '<line class="chart__grid" x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + y + '" y2="' + y + '"/>';
      yLabels += '<text class="chart__axis" x="' + (pad.l - 12) + '" y="' + (y + 4) + '" text-anchor="end">' + fmtCompact(step * g).replace(/^0$/, "0M") + "</text>";
    }

    var labelCount = Math.min(5, n);
    var xLabels = "";
    for (var k = 0; k < labelCount; k++) {
      var idx = Math.round((k * (n - 1)) / (labelCount - 1));
      var anchor = k === 0 ? "start" : k === labelCount - 1 ? "end" : "middle";
      xLabels += '<text class="chart__axis" x="' + pts[idx][0] + '" y="' + (h - 6) + '" text-anchor="' + anchor + '">' + fmtDay(rows[idx].usage_date) + "</text>";
    }

    el.innerHTML =
      '<svg viewBox="0 0 ' + w + " " + h + '" width="' + w + '" height="' + h + '" aria-hidden="true">' +
      '<defs><linearGradient id="usageFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b5bfd" stop-opacity=".22"/><stop offset="1" stop-color="#3b5bfd" stop-opacity="0"/></linearGradient></defs>' +
      grid +
      '<line class="chart__grid" x1="' + pad.l + '" x2="' + pad.l + '" y1="' + pad.t + '" y2="' + (pad.t + ih) + '" style="stroke:#dfe3f1"/>' +
      yLabels + xLabels +
      '<path d="' + area + '" fill="url(#usageFill)"/>' +
      '<path class="chart__line" d="' + line + '"/>' +
      '<line class="chart__guide" id="chartGuide" y1="' + pad.t + '" y2="' + (pad.t + ih) + '"/>' +
      '<circle class="chart__dot" id="chartDot" r="6"/>' +
      '<rect id="chartHit" x="' + pad.l + '" y="0" width="' + iw + '" height="' + h + '" fill="transparent"/>' +
      "</svg>" +
      '<div class="chart__tip" id="chartTip"></div>';

    chartGeom = { pts: pts, pad: pad, iw: iw, n: n };
    var maxIdx = vals.indexOf(Math.max.apply(null, vals));
    setActivePoint(state.activeIndex != null && state.activeIndex < n ? state.activeIndex : maxIdx, true);

    var hit = $("#chartHit");
    var onMove = function (e) {
      var rect = el.getBoundingClientRect();
      var x = e.clientX - rect.left - pad.l;
      var i = Math.round((x / iw) * (n - 1));
      setActivePoint(Math.max(0, Math.min(n - 1, i)), false);
    };
    hit.addEventListener("pointermove", onMove);
    hit.addEventListener("pointerdown", onMove);
    hit.addEventListener("pointerleave", function () { setActivePoint(maxIdx, true); });
  }

  function setActivePoint(i, isDefault) {
    if (!chartGeom) return;
    var p = chartGeom.pts[i], row = state.usageRows[i];
    var dot = $("#chartDot"), guide = $("#chartGuide"), tip = $("#chartTip");
    dot.setAttribute("cx", p[0]); dot.setAttribute("cy", p[1]);
    guide.setAttribute("x1", p[0]); guide.setAttribute("x2", p[0]);
    tip.innerHTML = fmtCompact(row.total_requests) + (isDefault ? "" : "<small>" + fmtDay(row.usage_date) + "</small>");
    var w = $("#usageChart").clientWidth;
    var half = tip.offsetWidth / 2;
    tip.style.left = Math.max(half, Math.min(w - half, p[0])) + "px";
    tip.style.top = p[1] + "px";
    if (!isDefault) state.activeIndex = null;
  }

  function loadUsage(range) {
    $("#usageChart").style.opacity = ".5";
    return Promise.all([api.getUsageSummary(range), api.getUsageDaily(range)]).then(function (res) {
      renderStats(res[0]);
      state.usageRows = res[1];
      state.activeIndex = null;
      $("#usageChart").style.opacity = "";
      renderChart();
    });
  }

  /* ---------------- code samples ---------------- */
  var KW = {
    curl: /\bcurl\b/.source,
    node: /\b(?:import|from|const|let|await|async|new|return)\b/.source,
    python: /\b(?:import|from|as|None|True|False|return)\b/.source,
    php: /<\?php|\b(?:new|echo|return)\b/.source
  };
  var STR = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/.source;
  var NUM = /\b\d+(?:\.\d+)?\b/.source;
  var FLAG = /(?:^|(?<=\s))--?[A-Za-z][\w-]*/.source;
  var VAR = /\$\w+/.source;
  var FN = /\b[A-Za-z_]\w*(?=\()/.source;
  var CLASSES = [null, "tk-str", "tk-num", "tk-kw", "tk-flag", "tk-var", "tk-fn"];

  function highlightLine(line, lang) {
    var re = new RegExp("(" + STR + ")|(" + NUM + ")|(" + KW[lang] + ")|(" + (lang === "curl" ? FLAG : "(?!)") + ")|(" + VAR + ")|(" + FN + ")", "g");
    var out = "", last = 0, m;
    while ((m = re.exec(line))) {
      if (m[0] === "") { re.lastIndex++; continue; }
      out += esc(line.slice(last, m.index));
      for (var g = 1; g < CLASSES.length; g++) {
        if (m[g] !== undefined) { out += '<span class="' + CLASSES[g] + '">' + esc(m[0]) + "</span>"; break; }
      }
      last = m.index + m[0].length;
    }
    return out + esc(line.slice(last));
  }

  function currentKey() { return keyFor(state.sandbox ? "test" : "live"); }

  function renderCode() {
    var src = state.samples[state.lang];
    if (!src) return;
    var k = currentKey();
    var shown = src.replace(/\{\{KEY\}\}/g, k ? k.key_prefix + "•••" : "YOUR_API_KEY");
    $("#codeBlock").innerHTML = shown.split("\n").map(function (l) {
      return '<span class="line">' + (highlightLine(l, state.lang) || " ") + "</span>";
    }).join("");
  }

  function setLang(lang) {
    state.lang = lang;
    $$("#codeTabs .tab").forEach(function (t) {
      var on = t.dataset.lang === lang;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
    });
    renderCode();
  }

  /* ---------------- onboarding ---------------- */
  function renderSteps(steps, justCompleted) {
    state.steps = steps;
    $("#stepList").innerHTML = steps.map(function (s) {
      var cls = "step" + (s.completed ? " is-done" : "") + (s.step_key === justCompleted ? " is-new" : "");
      return (
        '<li class="' + cls + '"><span class="step__num">' + s.position + "</span>" +
        '<div class="step__body"><strong>' + esc(s.title) + "</strong><span>" + esc(s.description) + "</span></div>" +
        svgIcon("i-check", "step__check") + "</li>"
      );
    }).join("");
  }

  function completeStep(stepKey) {
    var s = state.steps.filter(function (x) { return x.step_key === stepKey; })[0];
    if (!s || s.completed) return Promise.resolve();
    return api.completeOnboardingStep(stepKey).then(function (steps) { renderSteps(steps, stepKey); });
  }

  /* ---------------- status ---------------- */
  var STATUS_LABEL = { operational: "Operational", degraded: "Degraded", partial_outage: "Partial Outage", major_outage: "Major Outage", maintenance: "Maintenance" };
  var CHECK_ICON = '<svg class="status-row__icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#22c55e"/><path d="m7 12.5 3.2 3L17 9" stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var WARN_ICON = '<svg class="status-row__icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#f59e0b"/><path d="M12 7v6M12 16.5v.5" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>';

  function renderStatus(data) {
    var allOk = data.services.every(function (s) { return s.current_status === "operational"; });
    $("#statusList").innerHTML = data.services.map(function (s) {
      var ok = s.current_status === "operational";
      var mod = ok ? "" : s.current_status.indexOf("outage") !== -1 ? " status-row--outage" : " status-row--degraded";
      return (
        '<li class="status-row' + mod + '">' + (ok ? CHECK_ICON : WARN_ICON) +
        '<span class="status-row__name">' + esc(s.name) + "</span>" +
        '<span class="status-row__state"><span class="dot dot--green"></span>' + (STATUS_LABEL[s.current_status] || s.current_status) + "</span></li>"
      );
    }).join("");
    $("#statusBadge span:last-child").textContent = allOk ? "All Systems Operational" : "Some Systems Degraded";
    $("#statusSubtitle").textContent = allOk ? "Our services are running smoothly." : "We're investigating an issue.";
    $("#uptimeValue").textContent = data.uptime_30d + "%";
  }

  /* ---------------- notifications ---------------- */
  var NOTIF_ICON = { warning: "i-alert", success: "i-check", info: "i-package" };
  function renderNotifications(list) {
    var unread = list.filter(function (n) { return !n.is_read; }).length;
    var badge = $("#notifCount");
    badge.textContent = unread ? String(unread) : "";
    badge.dataset.count = unread;
    $("#notifBtn").setAttribute("aria-label", "Notifications" + (unread ? " (" + unread + " unread)" : ""));
    $("#notifList").innerHTML = list.length ? list.map(function (n) {
      return (
        '<li class="notif__item' + (n.is_read ? "" : " is-unread") + '" data-id="' + esc(n.id) + '"' + (n.link ? ' data-link="' + esc(n.link) + '" style="cursor:pointer"' : "") + ">" +
        '<span class="notif__icon notif__icon--' + n.type + '">' + svgIcon(NOTIF_ICON[n.type] || "i-bell", "icon--sm") + "</span>" +
        "<div><strong>" + esc(n.title) + "</strong><p>" + esc(n.body) + '</p><time datetime="' + n.created_at + '">' + timeAgo(n.created_at) + "</time></div></li>"
      );
    }).join("") : '<li class="search__empty">You\'re all caught up.</li>';
  }

  /* ---------------- popovers ---------------- */
  var openPopover = null;
  function togglePopover(btn, panel, force) {
    var willOpen = force !== undefined ? force : panel.hidden;
    if (openPopover && openPopover.panel !== panel) closePopover();
    panel.hidden = !willOpen;
    btn.setAttribute("aria-expanded", willOpen ? "true" : "false");
    openPopover = willOpen ? { btn: btn, panel: panel } : null;
  }
  function closePopover() {
    if (!openPopover) return;
    openPopover.panel.hidden = true;
    openPopover.btn.setAttribute("aria-expanded", "false");
    openPopover = null;
  }

  /* ---------------- sidebar drawer ---------------- */
  var mqDrawer = window.matchMedia("(max-width: 1024px)");
  function setDrawer(open) {
    var sb = $("#sidebar");
    sb.classList.toggle("is-open", open);
    $("#scrim").hidden = !open;
    $("#menuBtn").setAttribute("aria-expanded", open ? "true" : "false");
    document.body.style.overflow = open ? "hidden" : "";
    if (open) setTimeout(function () { $("#sidebarClose").focus(); }, 50);
  }

  /* ---------------- search ---------------- */
  var searchTimer, searchResults = [], searchActive = -1;
  function highlightMatch(text, q) {
    var i = text.toLowerCase().indexOf(q.toLowerCase());
    if (!q || i < 0) return esc(text);
    return esc(text.slice(0, i)) + "<mark>" + esc(text.slice(i, i + q.length)) + "</mark>" + esc(text.slice(i + q.length));
  }
  function renderSearch(q) {
    var box = $("#searchResults");
    if (!q.trim()) { box.hidden = true; return; }
    box.hidden = false;
    if (!searchResults.length) { box.innerHTML = '<div class="search__empty">No results for “' + esc(q) + "”</div>"; return; }
    box.innerHTML = searchResults.map(function (r, i) {
      var tag = r.kind === "endpoint"
        ? '<span class="search__tag search__tag--' + r.method.toLowerCase() + '">' + r.method + "</span>"
        : '<span class="search__tag search__tag--guide">GUIDE</span>';
      return '<div class="search__item' + (i === searchActive ? " is-active" : "") + '" role="option" data-i="' + i + '" aria-selected="' + (i === searchActive) + '">' + tag +
        "<div><strong>" + highlightMatch(r.title, q) + "</strong><small>" + highlightMatch(r.path, q) + "</small></div></div>";
    }).join("");
  }
  function chooseResult(i) {
    var r = searchResults[i];
    if (!r) return;
    $("#searchResults").hidden = true;
    $("#searchInput").blur();
    openView("docs", r.slug);
  }

  /* ---------------- view helpers ---------------- */
  function fmtDate(iso) { var d = new Date(iso); return MONTHS[d.getMonth()] + " " + d.getDate() + ", " + d.getFullYear(); }
  function inline(s) { return esc(s).replace(/`([^`]+)`/g, "<code>$1</code>"); }
  function methodTag(m) { return '<span class="search__tag search__tag--' + esc(m.toLowerCase()) + '">' + esc(m) + "</span>"; }
  function field(form, name) { return form.elements[name]; }
  function firstName() { return ($("#profileName").textContent || "").split(/\s+/)[0]; }

  function vBtn(action, attrs, icon, label, extra) {
    return '<button type="button" class="btn btn--sm btn--ghost' + (extra ? " " + extra : "") + '" data-action="' + action + '" ' + (attrs || "") + ">" +
      svgIcon(icon, "icon--sm") + "<span>" + esc(label) + "</span></button>";
  }

  function btnLabel(btn, text) { var s = btn.querySelector("span"); if (s) s.textContent = text; else btn.textContent = text; }

  function busy(btn, text) {
    var label = btn.querySelector("span") ? btn.querySelector("span").textContent : btn.textContent;
    btn.disabled = true;
    btnLabel(btn, text);
    return function () { btn.disabled = false; btnLabel(btn, label); };
  }

  // First click arms the button, a second click within 4s confirms.
  function confirmStep(btn, prompt) {
    if (btn.dataset.armed) return true;
    var label = btn.querySelector("span").textContent;
    btn.dataset.armed = "1";
    btnLabel(btn, prompt || "Click again to confirm");
    setTimeout(function () { if (btn.isConnected) { delete btn.dataset.armed; btnLabel(btn, label); } }, 4000);
    return false;
  }

  function copyWithFeedback(btn, text, message) {
    copyText(text).then(function () {
      var label = btn.querySelector("span") ? btn.querySelector("span").textContent : btn.textContent;
      btnLabel(btn, "Copied");
      toast(message || "Copied to clipboard");
      setTimeout(function () { if (btn.isConnected) btnLabel(btn, label); }, 1600);
    }, function () { toast("Couldn't access the clipboard", "error"); });
  }

  function fillKey(src, reveal) {
    var k = currentKey();
    return src.replace(/\{\{KEY\}\}/g, k ? (reveal ? k.mock_token : k.key_prefix + "•••") : "YOUR_API_KEY");
  }

  function selectHtml(name, options, value) {
    return '<div class="select"><select name="' + name + '">' + options.map(function (o) {
      return '<option value="' + o[0] + '"' + (o[0] === value ? " selected" : "") + ">" + esc(o[1]) + "</option>";
    }).join("") + "</select>" + svgIcon("i-chevron-down", "icon--sm") + "</div>";
  }

  /* ---------------- views (Docs, Keys, Webhooks, SDKs, Support, Account, Settings) ---------------- */
  var view = { name: null, seq: 0, locked: false, navBefore: null, lastFocus: null, codes: [], openTicket: null };

  function setNavActive(a) {
    $$(".nav__item").forEach(function (n) { n.classList.remove("is-active"); n.removeAttribute("aria-current"); });
    if (a) { a.classList.add("is-active"); a.setAttribute("aria-current", "page"); }
  }

  function setHash(h) {
    try { history.replaceState(null, "", h ? "#" + h : location.pathname + location.search); } catch (e) { /* file:// in some browsers */ }
  }

  function openView(name, arg, navEl) {
    var v = VIEWS[name];
    if (!v || view.locked) return;
    var modal = $("#viewModal");
    closePopover();
    if ($("#sidebar").classList.contains("is-open")) setDrawer(false);
    if (modal.hidden) { view.navBefore = $(".nav__item.is-active"); view.lastFocus = document.activeElement; }
    if (navEl) setNavActive(navEl);
    view.name = name;
    view.locked = !!v.locked;
    $("#viewTitle").textContent = v.title;
    $("#viewBox").className = "modal__box modal__box--view" + (v.size ? " modal__box--" + v.size : "");
    $("#viewClose").hidden = view.locked;
    $("#viewBody").innerHTML = '<div class="skeleton skeleton--row"></div>';
    modal.hidden = false;
    if (!v.hidden) setHash(name + (arg ? "/" + arg : ""));
    paintView(arg).then(function () {
      var focusEl = view.locked ? $("#viewBody [data-action]") : $("#viewClose");
      if (focusEl) focusEl.focus();
    });
  }

  function paintView(arg, keepScroll) {
    var v = VIEWS[view.name], seq = ++view.seq, body = $("#viewBody"), top = body.scrollTop;
    return Promise.resolve().then(function () { return v.render(arg); }).then(function (html) {
      if (seq !== view.seq) return;
      body.innerHTML = html;
      body.scrollTop = keepScroll ? top : 0;
      if (v.after) v.after(body, arg);
    }, function (err) {
      if (seq === view.seq) body.innerHTML = '<div class="v-empty">Couldn\'t load this page. ' + esc((err && err.message) || "") + "</div>";
    });
  }

  function closeView() {
    var modal = $("#viewModal");
    if (modal.hidden || view.locked) return;
    modal.hidden = true;
    view.name = null;
    view.seq++;
    setHash("");
    setNavActive(view.navBefore);
    if (view.lastFocus && view.lastFocus.focus) view.lastFocus.focus();
  }

  function routeHash() {
    var parts = location.hash.slice(1).split("/");
    var v = VIEWS[parts[0]];
    if (v && !v.hidden && parts[0] !== view.name) openView(parts[0], parts[1] ? decodeURIComponent(parts[1]) : null);
  }

  /* --- docs --- */
  function docHtml(doc, list) {
    view.codes = [];
    var head = "<h4>" + esc(doc.title) + "</h4>" + (doc.kind === "endpoint"
      ? '<div class="doc__path">' + methodTag(doc.method) + "<span>" + esc(doc.path) + "</span></div>"
      : '<p class="doc__summary">' + esc(doc.summary) + "</p>");
    var body = doc.blocks.map(function (b) {
      if (b.h) return "<h5>" + esc(b.h) + "</h5>";
      if (b.p) return "<p>" + inline(b.p) + "</p>";
      if (b.ul) return "<ul>" + b.ul.map(function (li) { return "<li>" + inline(li) + "</li>"; }).join("") + "</ul>";
      if (b.code) {
        view.codes.push(b.code);
        return '<pre><button type="button" class="btn btn--code" data-action="copy-code" data-i="' + (view.codes.length - 1) + '"><span>Copy</span></button><code>' + esc(fillKey(b.code)) + "</code></pre>";
      }
      if (b.table) {
        return '<div class="v-table"><table><thead><tr>' + b.table.head.map(function (h) { return "<th>" + esc(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
          b.table.rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + inline(c) + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>";
      }
      return "";
    }).join("");
    var i = list.map(function (a) { return a.slug; }).indexOf(doc.slug);
    var prev = list[i - 1], next = list[i + 1];
    var foot = '<div class="doc__foot">' +
      (prev ? '<button type="button" class="btn btn--sm btn--ghost" data-action="doc" data-slug="' + esc(prev.slug) + '">← ' + esc(prev.title) + "</button>" : "<span></span>") +
      (next ? '<button type="button" class="btn btn--sm btn--ghost" data-action="doc" data-slug="' + esc(next.slug) + '">' + esc(next.title) + " →</button>" : "") +
      "</div>";
    return head + body + foot;
  }

  function renderDocsView(slug) {
    return api.listDocs().then(function (res) {
      view.docs = res.articles;
      var cur = res.articles.filter(function (a) { return a.slug === slug; })[0] || res.articles[0];
      var nav = res.categories.map(function (c) {
        var items = res.articles.filter(function (a) { return a.category === c; });
        if (!items.length) return "";
        return "<h5>" + esc(c) + "</h5>" + items.map(function (a) {
          return '<button type="button" class="docs__link' + (a.slug === cur.slug ? " is-active" : "") + '" data-action="doc" data-slug="' + esc(a.slug) + '">' +
            (a.kind === "endpoint" ? methodTag(a.method) : "") + "<span>" + esc(a.title) + "</span></button>";
        }).join("");
      }).join("");
      return api.getDoc(cur.slug).then(function (doc) {
        setHash("docs/" + doc.slug);
        return '<div class="docs"><nav class="docs__nav" aria-label="Documentation">' + nav + '</nav><article class="doc" id="docArticle">' + docHtml(doc, view.docs) + "</article></div>";
      });
    });
  }

  function showDoc(slug) {
    api.getDoc(slug).then(function (doc) {
      if (view.name !== "docs") return;
      $("#docArticle").innerHTML = docHtml(doc, view.docs);
      $$("#viewBody .docs__link").forEach(function (b) { b.classList.toggle("is-active", b.dataset.slug === slug); });
      $("#viewBody").scrollTop = 0;
      setHash("docs/" + slug);
    }, function () { toast("Couldn't open that article", "error"); });
  }

  /* --- API keys --- */
  function maskedKey(k) { return k.key_prefix + "••••••••••••" + k.last_four; }

  function renderKeysView() {
    return api.getApiKeys().then(function (keys) {
      renderKeys(keys);
      return '<section class="v-section"><p class="v-muted">Keys authenticate your requests. Test keys never move real money. Rolling a key revokes the old one immediately, so update your integration right after.</p>' +
        '<div class="v-list">' + keys.map(function (k) {
          return '<div class="v-item"><div class="v-item__top"><span class="v-item__title">' + esc(k.name) + "</span>" + keyBadge(k) + "</div>" +
            '<div class="v-mono" data-secret-for="' + esc(k.id) + '">' + esc(maskedKey(k)) + "</div>" +
            '<div class="v-item__meta">Created ' + fmtDate(k.created_at) + " · " + (k.last_used_at ? "Last used " + timeAgo(k.last_used_at) : "Never used") + "</div>" +
            '<div class="v-actions">' +
            vBtn("reveal-key", 'data-id="' + esc(k.id) + '"', "i-eye", "Reveal") +
            vBtn("copy-key", 'data-id="' + esc(k.id) + '"', "i-copy", "Copy") +
            vBtn("roll-key", 'data-id="' + esc(k.id) + '"', "i-refresh", "Roll key", "btn--danger") +
            "</div></div>";
        }).join("") + "</div></section>";
    });
  }

  /* --- webhooks --- */
  function renderWebhooksView() {
    return api.getWebhooks().then(function (res) {
      view.webhooks = res.endpoints;
      var env = state.sandbox ? "test" : "live";
      var checks = res.event_types.map(function (t) {
        return '<label><input type="checkbox" name="events" value="' + esc(t) + '"' + (t.indexOf("payment.") === 0 ? " checked" : "") + ">" + esc(t) + "</label>";
      }).join("");
      var form =
        '<section class="v-section"><h4>Add an endpoint</h4><p class="v-muted">Events from your <strong>' + (env === "test" ? "Sandbox" : "Live") +
        "</strong> environment will be POSTed to this URL. Toggle Sandbox Mode to switch environments.</p>" +
        '<form class="v-form" data-form="webhook" novalidate>' +
        '<div class="v-row"><label class="v-field">Endpoint URL<input name="url" type="url" inputmode="url" placeholder="https://example.com/webhooks" required></label>' +
        '<label class="v-field">Description<input name="description" maxlength="255" placeholder="Optional"></label></div>' +
        '<div class="v-field">Events to send<div class="v-checks">' + checks + "</div></div>" +
        '<div class="v-form__foot"><button type="submit" class="btn btn--blue btn--sm">Add endpoint</button></div></form></section>';
      var list = res.endpoints.length ? '<div class="v-list">' + res.endpoints.map(function (w) {
        var status = w.consecutive_failures > 0
          ? '<span class="badge badge--warn">Failing (' + w.consecutive_failures + ")</span>"
          : '<span class="badge badge--active"><span class="dot dot--green"></span>Enabled</span>';
        var envBadge = w.environment === "live" ? '<span class="badge badge--muted">Live</span>' : '<span class="badge badge--test">Test</span>';
        var deliveries = (w.deliveries || []).length ? '<div class="v-deliveries">' + w.deliveries.map(function (d) {
          return '<div class="v-delivery"><span class="dot ' + (d.status === "delivered" ? "dot--green" : "dot--red") + '"></span><span>' + esc(d.event_type) + "</span>" +
            "<span>" + (d.status === "delivered" ? "Delivered" : "Failed") + (d.response_status ? " · " + d.response_status : "") + " · " + d.duration_ms + " ms</span>" +
            '<time datetime="' + d.created_at + '">' + timeAgo(d.created_at) + "</time></div>";
        }).join("") + "</div>" : "";
        var id = 'data-id="' + esc(w.id) + '"';
        return '<div class="v-item"><div class="v-item__top"><span class="v-item__title">' + esc(w.url) + "</span>" + envBadge + status + "</div>" +
          '<div class="v-item__meta">' + (w.description ? esc(w.description) + " · " : "") + "Added " + fmtDate(w.created_at) + "</div>" +
          '<div class="v-tags">' + w.enabled_events.map(function (e) { return '<span class="v-tag">' + esc(e) + "</span>"; }).join("") + "</div>" +
          '<div class="v-mono" data-secret-for="' + esc(w.id) + '">whsec_••••••••••••' + esc(w.signing_secret.slice(-4)) + "</div>" +
          '<div class="v-actions">' +
          vBtn("send-webhook", id, "i-send", "Send test event") +
          vBtn("reveal-secret", id, "i-eye", "Reveal secret") +
          vBtn("copy-secret", id, "i-copy", "Copy secret") +
          vBtn("rotate-secret", id, "i-refresh", "Rotate secret") +
          vBtn("delete-webhook", id, "i-trash", "Delete", "btn--danger") +
          "</div>" + deliveries + "</div>";
      }).join("") + "</div>" : '<div class="v-empty">No endpoints yet. Add one above to start receiving events.</div>';
      return form + '<section class="v-section"><h4>Endpoints</h4><p class="v-muted">' + res.endpoints.length + " registered · signatures explained in " +
        '<button type="button" class="link-btn" data-action="open-view" data-view="docs" data-arg="webhook-signatures">Webhook signatures</button></p>' + list + "</section>";
    });
  }

  function findWebhook(id) { return (view.webhooks || []).filter(function (w) { return w.id === id; })[0]; }

  /* --- SDKs --- */
  function renderSdksView() {
    return api.getSdkLibraries().then(function (libs) {
      return '<section class="v-section"><p class="v-muted">Official, open-source client libraries. Prefer raw HTTP? Every endpoint works with cURL — see the ' +
        '<button type="button" class="link-btn" data-action="open-view" data-view="docs">API Documentation</button>.</p><div class="v-list">' +
        libs.map(function (l) {
          return '<div class="v-item"><div class="v-item__top"><span class="v-item__title">' + esc(l.display_name) + '</span><span class="badge badge--test">v' + esc(l.latest_version) + "</span></div>" +
            '<div class="v-item__meta">' + esc(l.package_name) + "</div>" +
            '<div class="doc v-code"><pre><button type="button" class="btn btn--code" data-action="copy-text" data-text="' + esc(l.install_command) + '"><span>Copy</span></button><code>' + esc(l.install_command) + "</code></pre></div>" +
            '<div class="v-actions">' + vBtn("sdk-sample", 'data-lang="' + esc(l.language) + '"', "i-code", "Show code sample") +
            (l.repository_url ? '<a class="btn btn--sm btn--ghost" href="' + esc(l.repository_url) + '" target="_blank" rel="noopener noreferrer">' + svgIcon("i-external", "icon--sm") + "<span>Source code</span></a>" : "") +
            "</div></div>";
        }).join("") + "</div></section>";
    });
  }

  /* --- support --- */
  var TICKET_CATEGORIES = [["integration", "Integration"], ["payments", "Payments"], ["webhooks", "Webhooks"], ["account", "Account & keys"], ["billing", "Billing"]];
  var TICKET_PRIORITIES = [["low", "Low"], ["normal", "Normal"], ["high", "High"], ["urgent", "Urgent — production down"]];

  function renderSupportView() {
    return api.getSupportTickets().then(function (tickets) {
      var guides = [["errors", "Error codes"], ["webhook-signatures", "Webhook signatures"], ["rate-limits", "Rate limits"], ["auth", "Authentication"]];
      var help = '<section class="v-section"><h4>Quick answers</h4><p class="v-muted">Most questions are covered in the docs.</p><div class="v-actions">' +
        guides.map(function (g) { return vBtn("open-view", 'data-view="docs" data-arg="' + g[0] + '"', "i-book", g[1]); }).join("") + "</div></section>";
      var form = '<section class="v-section"><h4>Contact support</h4><p class="v-muted">Our developer-support team replies within 4 business hours.</p>' +
        '<form class="v-form" data-form="ticket" novalidate>' +
        '<label class="v-field">Subject<input name="subject" maxlength="200" placeholder="e.g. bKash payments stuck in pending" required></label>' +
        '<div class="v-row"><label class="v-field">Category' + selectHtml("category", TICKET_CATEGORIES, "integration") + "</label>" +
        '<label class="v-field">Priority' + selectHtml("priority", TICKET_PRIORITIES, "normal") + "</label></div>" +
        '<label class="v-field"><span>Request ID <span class="v-muted">(optional, from the error response)</span></span><input name="request_id" maxlength="40" placeholder="req_…"></label>' +
        '<label class="v-field">Message<textarea name="message" placeholder="What happened, what you expected, and steps to reproduce." required></textarea></label>' +
        '<div class="v-form__foot"><button type="submit" class="btn btn--blue btn--sm">Submit ticket</button></div></form></section>';
      var list = tickets.length ? '<div class="v-list">' + tickets.map(function (t) {
        var open = view.openTicket === t.id;
        var badge = t.status === "closed" ? '<span class="badge badge--muted">Closed</span>' : '<span class="badge badge--test">Open</span>';
        var cat = (TICKET_CATEGORIES.filter(function (c) { return c[0] === t.category; })[0] || [0, t.category])[1];
        var thread = !open ? "" : '<div class="v-thread">' + t.messages.map(function (m) {
          return '<div class="v-msg' + (m.is_staff ? " v-msg--staff" : "") + '"><div class="v-msg__head">' + esc(m.author) + " · " + timeAgo(m.created_at) + "</div><p>" + esc(m.body) + "</p></div>";
        }).join("") + "</div>" + (t.status === "closed" ? "" :
          '<form class="v-form" data-form="reply" data-id="' + esc(t.id) + '" style="margin-top:12px" novalidate>' +
          '<label class="v-field">Reply<textarea name="body" placeholder="Add more details…"></textarea></label>' +
          '<div class="v-form__foot">' + vBtn("close-ticket", 'data-id="' + esc(t.id) + '"', "i-check", "Mark as resolved") +
          '<button type="submit" class="btn btn--blue btn--sm">Send reply</button></div></form>');
        return '<div class="v-item"><div class="v-item__top"><span class="v-item__title">' + esc(t.subject) + "</span>" + badge + "</div>" +
          '<div class="v-item__meta">' + esc(t.public_id) + " · " + esc(cat) + " · " + esc(t.priority) + " priority · " + fmtDate(t.created_at) +
          (t.related_request_id ? " · " + esc(t.related_request_id) : "") + "</div>" +
          '<div class="v-actions">' + vBtn("ticket-toggle", 'data-id="' + esc(t.id) + '"', "i-chevron-down", (open ? "Hide" : "View") + " conversation (" + t.messages.length + ")") + "</div>" +
          thread + "</div>";
      }).join("") + "</div>" : '<div class="v-empty">You haven\'t opened any tickets.</div>';
      return help + form + '<section class="v-section"><h4>Your tickets</h4><p class="v-muted">' + tickets.length + " total</p>" + list + "</section>";
    });
  }

  /* --- account --- */
  function renderAccountView() {
    return api.getCurrentUser().then(function (u) {
      return '<section class="v-section"><p class="v-muted">This is how you appear to teammates and on support tickets.</p>' +
        '<form class="v-form" data-form="account" novalidate>' +
        '<div class="v-row"><label class="v-field">Full name<input name="full_name" maxlength="120" value="' + esc(u.full_name) + '" required autocomplete="name"></label>' +
        '<label class="v-field">Email<input name="email" type="email" maxlength="254" value="' + esc(u.email) + '" required autocomplete="email"></label></div>' +
        '<div class="v-row"><label class="v-field">Job title<input name="role_label" maxlength="80" value="' + esc(u.role_label) + '"></label>' +
        '<label class="v-field">Organization<input value="' + esc(u.organization ? u.organization.name : "") + '" readonly></label></div>' +
        '<div class="v-form__foot"><button type="submit" class="btn btn--blue btn--sm">Save changes</button></div></form></section>';
    });
  }

  /* --- settings --- */
  function renderSettingsView() {
    return api.getPreferences().then(function (p) {
      function row(title, desc, control) {
        return '<div class="v-setting"><div><strong>' + esc(title) + '</strong><span class="v-muted">' + esc(desc) + "</span></div>" + control + "</div>";
      }
      return '<section class="v-section"><h4>Preferences</h4><p class="v-muted">Saved to your profile and applied on every visit.</p>' +
        '<form class="v-form" data-form="settings">' +
        row("Sandbox mode", "Use test keys and the sandbox by default.", '<input type="checkbox" class="switch" role="switch" name="sandbox_mode" aria-label="Sandbox mode"' + (p.sandbox_mode ? " checked" : "") + ">") +
        row("Default code language", "Tab shown first in code samples.", selectHtml("default_code_language", [["curl", "cURL"], ["node", "Node.js"], ["python", "Python"], ["php", "PHP"]], p.default_code_language || "curl")) +
        row("Default usage range", "Range shown in the API Usage Overview.", selectHtml("default_usage_range", [["7d", "Last 7 Days"], ["30d", "Last 30 Days"], ["90d", "Last 90 Days"]], p.default_usage_range || "30d")) +
        '<div class="v-form__foot"><button type="submit" class="btn btn--blue btn--sm">Save preferences</button></div></form></section>' +
        '<section class="v-section"><h4>Demo data</h4><p class="v-muted">Everything you change in this portal is stored in this browser. Resetting restores the original keys, webhooks, tickets and settings.</p>' +
        vBtn("reset-data", "", "i-trash", "Reset demo data", "btn--danger") + "</section>";
    });
  }

  function applyPreferences(p) {
    state.sandbox = !!p.sandbox_mode;
    $("#sandboxToggle").checked = state.sandbox;
    if (p.default_code_language && state.samples[p.default_code_language]) setLang(p.default_code_language);
    else renderCode();
    var range = $("#rangeSelect");
    if (p.default_usage_range && range.value !== p.default_usage_range) { range.value = p.default_usage_range; loadUsage(range.value); }
  }

  /* --- sign out --- */
  function renderLogoutView() {
    return '<div class="v-section"><p class="v-muted" style="font-size:13.5px;margin-bottom:18px">You\'ll be signed out of the developer portal on this device. Your keys, webhooks and settings are kept.</p>' +
      '<div class="v-form__foot"><button type="button" class="btn btn--sm btn--ghost" data-action="close-view">Cancel</button>' +
      vBtn("sign-out", "", "i-logout", "Sign out", "btn--danger") + "</div></div>";
  }

  function renderSignedOutView() {
    return '<div class="v-section"><p class="v-muted" style="font-size:13.5px;margin-bottom:18px">You have been signed out of Purpose Gateway.</p>' +
      '<div class="v-form__foot"><button type="button" class="btn btn--blue btn--sm" data-action="sign-in"><span>Sign back in</span></button></div></div>';
  }

  var VIEWS = {
    docs: { title: "API Documentation", size: "wide", render: renderDocsView, after: function () { completeStep("read_docs"); } },
    keys: { title: "API Keys", render: renderKeysView, after: function () { completeStep("get_keys"); } },
    webhooks: { title: "Webhooks", render: renderWebhooksView },
    sdks: { title: "SDK & Libraries", render: renderSdksView },
    support: { title: "Support Center", render: renderSupportView },
    account: { title: "Account", render: renderAccountView },
    settings: { title: "Settings", render: renderSettingsView },
    logout: { title: "Sign out", size: "narrow", render: renderLogoutView },
    signedout: { title: "Signed out", size: "narrow", render: renderSignedOutView, locked: true, hidden: true }
  };

  /* --- view interactions (event delegation) --- */
  function toggleSecret(el, secret, masked, showLabel) {
    var box = $('[data-secret-for="' + el.dataset.id + '"]', $("#viewBody"));
    var shown = el.dataset.shown === "1";
    box.textContent = shown ? masked : secret;
    el.dataset.shown = shown ? "" : "1";
    btnLabel(el, shown ? showLabel : "Hide");
  }

  var ACTIONS = {
    "close-view": closeView,
    "open-view": function (el) { openView(el.dataset.view, el.dataset.arg || null); },
    "doc": function (el) { showDoc(el.dataset.slug); },
    "copy-code": function (el) { copyWithFeedback(el, fillKey(view.codes[+el.dataset.i], true), "Code sample copied"); },
    "copy-text": function (el) { copyWithFeedback(el, el.dataset.text); },

    "reveal-key": function (el) {
      var k = state.keys.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (k) toggleSecret(el, k.mock_token, maskedKey(k), "Reveal");
    },
    "copy-key": function (el) {
      var k = state.keys.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (k) copyWithFeedback(el, k.mock_token, k.name + " copied to clipboard");
    },
    "roll-key": function (el) {
      if (!confirmStep(el, "Click again to roll")) return;
      var done = busy(el, "Rolling…");
      api.rollApiKey(el.dataset.id).then(function (k) {
        renderKeys(state.keys.map(function (x) { return x.id === k.id ? k : x; }));
        renderCode();
        toast(k.name + " rolled — the old key no longer works");
        return Promise.all([paintView(null, true), completeStep("get_keys")]);
      }).catch(function (err) { done(); toast(err.message || "Couldn't roll the key", "error"); });
    },

    "send-webhook": function (el) {
      var done = busy(el, "Sending…");
      api.sendTestWebhook(el.dataset.id).then(function (r) {
        if (r.delivery.status === "delivered") toast("Test " + r.delivery.event_type + " delivered in " + r.delivery.duration_ms + " ms");
        else toast("Couldn't reach " + r.endpoint.url, "error");
        return paintView(null, true);
      }).catch(function (err) { done(); toast(err.message || "Test delivery failed", "error"); });
    },
    "reveal-secret": function (el) {
      var w = findWebhook(el.dataset.id);
      if (w) toggleSecret(el, w.signing_secret, "whsec_••••••••••••" + w.signing_secret.slice(-4), "Reveal secret");
    },
    "copy-secret": function (el) {
      var w = findWebhook(el.dataset.id);
      if (w) copyWithFeedback(el, w.signing_secret, "Signing secret copied");
    },
    "rotate-secret": function (el) {
      if (!confirmStep(el, "Click again to rotate")) return;
      var done = busy(el, "Rotating…");
      api.rotateWebhookSecret(el.dataset.id).then(function () {
        toast("Signing secret rotated — update your server");
        return paintView(null, true);
      }).catch(function (err) { done(); toast(err.message || "Couldn't rotate the secret", "error"); });
    },
    "delete-webhook": function (el) {
      if (!confirmStep(el, "Click again to delete")) return;
      var done = busy(el, "Deleting…");
      api.deleteWebhook(el.dataset.id).then(function () {
        toast("Endpoint deleted");
        return paintView(null, true);
      }).catch(function (err) { done(); toast(err.message || "Couldn't delete the endpoint", "error"); });
    },

    "sdk-sample": function (el) {
      var lang = el.dataset.lang;
      closeView();
      setLang(lang);
      $("#sandbox").scrollIntoView({ behavior: "smooth", block: "center" });
      toast("Showing the " + $('#codeTabs .tab[data-lang="' + lang + '"]').textContent + " sample");
    },

    "ticket-toggle": function (el) {
      view.openTicket = view.openTicket === el.dataset.id ? null : el.dataset.id;
      paintView(null, true);
    },
    "close-ticket": function (el) {
      var done = busy(el, "Resolving…");
      api.closeSupportTicket(el.dataset.id).then(function (t) {
        toast(t.public_id + " marked as resolved");
        return paintView(null, true);
      }).catch(function (err) { done(); toast(err.message, "error"); });
    },

    "reset-data": function (el) {
      if (!confirmStep(el, "Click again to reset everything")) return;
      busy(el, "Resetting…");
      api.resetDemoData().then(function () { setHash(""); location.reload(); });
    },

    "sign-out": function (el) {
      busy(el, "Signing out…");
      api.signOut().then(function () { view.locked = false; openView("signedout"); });
    },
    "sign-in": function (el) {
      busy(el, "Signing in…");
      api.signIn().then(function () {
        view.locked = false;
        closeView();
        toast("Welcome back, " + firstName());
      });
    }
  };

  var FORMS = {
    webhook: function (f) {
      var btn = f.querySelector('[type="submit"]'), done = busy(btn, "Adding…");
      var events = $$('input[name="events"]:checked', f).map(function (c) { return c.value; });
      api.createWebhook({
        url: field(f, "url").value, description: field(f, "description").value,
        enabled_events: events, environment: state.sandbox ? "test" : "live"
      }).then(function () {
        toast("Endpoint added — reveal the signing secret to verify events");
        return paintView(null, true);
      }).catch(function (err) { done(); toast(err.message, "error"); field(f, "url").focus(); });
    },
    ticket: function (f) {
      var btn = f.querySelector('[type="submit"]'), done = busy(btn, "Submitting…");
      api.createSupportTicket({
        subject: field(f, "subject").value, category: field(f, "category").value, priority: field(f, "priority").value,
        related_request_id: field(f, "request_id").value, message: field(f, "message").value
      }).then(function (t) {
        view.openTicket = t.id;
        toast("Ticket " + t.public_id + " created");
        return paintView(null, true);
      }).catch(function (err) { done(); toast(err.message, "error"); });
    },
    reply: function (f) {
      var btn = f.querySelector('[type="submit"]'), done = busy(btn, "Sending…");
      api.replySupportTicket(f.dataset.id, field(f, "body").value).then(function () {
        toast("Reply sent");
        return paintView(null, true);
      }).catch(function (err) { done(); toast(err.message, "error"); });
    },
    account: function (f) {
      var btn = f.querySelector('[type="submit"]'), done = busy(btn, "Saving…");
      api.updateCurrentUser({
        full_name: field(f, "full_name").value, email: field(f, "email").value, role_label: field(f, "role_label").value
      }).then(function (u) {
        done();
        renderUser(u);
        toast("Profile updated");
      }).catch(function (err) { done(); toast(err.message, "error"); });
    },
    settings: function (f) {
      var btn = f.querySelector('[type="submit"]'), done = busy(btn, "Saving…");
      api.updatePreferences({
        sandbox_mode: field(f, "sandbox_mode").checked,
        default_code_language: field(f, "default_code_language").value,
        default_usage_range: field(f, "default_usage_range").value
      }).then(function (p) {
        done();
        applyPreferences(p);
        toast("Preferences saved");
      }).catch(function () { done(); toast("Couldn't save preferences", "error"); });
    }
  };

  /* ---------------- tutorial ---------------- */
  var CHAPTER_MS = 7000, TICK_MS = 200;
  var tut = { data: null, i: 0, elapsed: 0, playing: false, timer: null, idleHtml: "" };
  var ICON_PREV = '<svg viewBox="0 0 24 24" class="icon"><polyline points="15 18 9 12 15 6"/></svg>';
  var ICON_NEXT = '<svg viewBox="0 0 24 24" class="icon"><polyline points="9 18 15 12 9 6"/></svg>';
  var ICON_PLAY = '<svg viewBox="0 0 24 24"><polygon points="8 5 19 12 8 19"/></svg>';
  var ICON_PAUSE = '<svg viewBox="0 0 24 24"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';

  function fmtClock(ms) { var s = Math.round(ms / 1000); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }

  function openTutorial() {
    resetTutorial();
    $("#tutorialModal").hidden = false;
    $("#tutorialModal [data-close]").focus();
    api.getTutorial().then(function (t) {
      tut.data = t;
      $("#tutorialTitle").textContent = t.title;
      var desc = $("#tutorialDesc");
      if (desc) desc.textContent = t.description;
    });
  }

  function closeTutorial() {
    if ($("#tutorialModal").hidden) return;
    $("#tutorialModal").hidden = true;
    resetTutorial();
    $("#tutorialBtn").focus();
  }

  function resetTutorial() {
    clearInterval(tut.timer);
    tut.playing = false;
    var stage = $("#tutorialStage");
    stage.classList.remove("is-playing");
    stage.innerHTML = tut.idleHtml;
  }

  function startTutorial() {
    var t = tut.data, stage = $("#tutorialStage");
    if (!t) return;
    if (t.video_url) {
      stage.innerHTML = '<video controls autoplay playsinline src="' + esc(t.video_url) + '"></video>';
      return;
    }
    stage.classList.add("is-playing");
    stage.innerHTML = '<div class="walk"><div class="walk__stage"></div><div class="walk__bar">' +
      '<button type="button" class="walk__btn" data-walk="prev" aria-label="Previous step">' + ICON_PREV + "</button>" +
      '<button type="button" class="walk__btn walk__btn--play" data-walk="toggle" aria-label="Pause"></button>' +
      '<button type="button" class="walk__btn" data-walk="next" aria-label="Next step">' + ICON_NEXT + "</button>" +
      '<div class="walk__progress"><span></span></div><span class="walk__time"></span></div></div>';
    tut.i = 0; tut.elapsed = 0;
    drawChapter();
    playTutorial(true);
  }

  function drawChapter() {
    var c = tut.data.chapters[tut.i], n = tut.data.chapters.length;
    var old = $("#tutorialStage .walk__stage"), el = document.createElement("div");
    el.className = "walk__stage";
    el.setAttribute("aria-live", "polite");
    el.innerHTML = '<span class="walk__step">Step ' + (tut.i + 1) + " of " + n + "</span><h4>" + esc(c.title) + "</h4><p>" + esc(c.text) + "</p>" +
      (c.code ? "<pre>" + esc(fillKey(c.code)) + "</pre>" : "");
    old.replaceWith(el);
    updateTutorialBar();
  }

  function updateTutorialBar() {
    var total = tut.data.chapters.length * CHAPTER_MS, pos = tut.i * CHAPTER_MS + tut.elapsed;
    $("#tutorialStage .walk__progress span").style.width = Math.min(100, (pos / total) * 100) + "%";
    $("#tutorialStage .walk__time").textContent = fmtClock(pos) + " / " + fmtClock(total);
    var btn = $('#tutorialStage [data-walk="toggle"]');
    btn.innerHTML = tut.playing ? ICON_PAUSE : ICON_PLAY;
    btn.setAttribute("aria-label", tut.playing ? "Pause" : "Play");
  }

  function playTutorial(on) {
    clearInterval(tut.timer);
    tut.playing = on;
    var n = tut.data.chapters.length;
    if (on && tut.i === n - 1 && tut.elapsed >= CHAPTER_MS) { tut.i = 0; tut.elapsed = 0; drawChapter(); }
    if (on) {
      tut.timer = setInterval(function () {
        tut.elapsed += TICK_MS;
        if (tut.elapsed >= CHAPTER_MS) {
          if (tut.i < n - 1) { tut.i++; tut.elapsed = 0; drawChapter(); return; }
          tut.elapsed = CHAPTER_MS;
          playTutorial(false);
          return;
        }
        updateTutorialBar();
      }, TICK_MS);
    }
    updateTutorialBar();
  }

  function stepTutorial(delta) {
    var n = tut.data.chapters.length;
    tut.i = Math.max(0, Math.min(n - 1, tut.i + delta));
    tut.elapsed = 0;
    drawChapter();
  }

  /* ---------------- wire up ---------------- */
  function bind() {
    // nav + hash links
    document.addEventListener("click", function (e) {
      var a = e.target.closest('a[href^="#"]');
      if (!a) return;
      var hash = a.getAttribute("href");
      var id = hash.slice(1);
      var name = a.dataset.view || id;
      var target = id && document.getElementById(id);
      var isNav = a.classList.contains("nav__item");
      e.preventDefault();
      closePopover();
      // Links without an on-page section (Docs, Webhooks, SDKs, Support, Account…) open their view.
      if (VIEWS[name] && !VIEWS[name].hidden && (a.dataset.view || !target)) {
        openView(name, null, isNav ? a : null);
        return;
      }
      if (isNav) {
        setNavActive(a);
        if (mqDrawer.matches) setDrawer(false);
      }
      if (target) target.scrollIntoView({ behavior: "smooth", block: hash === "#portal" ? "start" : "center" });
    });

    // view modal
    var viewModal = $("#viewModal");
    viewModal.addEventListener("click", function (e) {
      if (e.target === viewModal || e.target.closest("[data-close]")) { closeView(); return; }
      var el = e.target.closest("[data-action]");
      if (el && !el.disabled && ACTIONS[el.dataset.action]) { e.preventDefault(); ACTIONS[el.dataset.action](el); }
    });
    viewModal.addEventListener("submit", function (e) {
      var f = e.target;
      if (!FORMS[f.dataset.form]) return;
      e.preventDefault();
      FORMS[f.dataset.form](f);
    });
    window.addEventListener("hashchange", routeHash);

    // notifications: open the related page and mark as read
    $("#notifList").addEventListener("click", function (e) {
      var item = e.target.closest(".notif__item[data-id]");
      if (!item) return;
      if (item.classList.contains("is-unread")) api.markNotificationRead(item.dataset.id).then(renderNotifications);
      if (item.dataset.link) openView(item.dataset.link);
    });

    // drawer
    $("#menuBtn").addEventListener("click", function () { setDrawer(true); });
    $("#sidebarClose").addEventListener("click", function () { setDrawer(false); $("#menuBtn").focus(); });
    $("#scrim").addEventListener("click", function () { setDrawer(false); });
    mqDrawer.addEventListener("change", function (e) { if (!e.matches) setDrawer(false); });

    // popovers
    $("#notifBtn").addEventListener("click", function (e) { e.stopPropagation(); togglePopover(this, $("#notifPanel")); });
    $("#profileBtn").addEventListener("click", function (e) { e.stopPropagation(); togglePopover(this, $("#profileMenu")); });
    $("#topAvatar").addEventListener("click", function (e) {
      e.stopPropagation();
      if (mqDrawer.matches) { setDrawer(true); setTimeout(function () { togglePopover($("#profileBtn"), $("#profileMenu"), true); }, 280); }
      else togglePopover($("#profileBtn"), $("#profileMenu"));
    });
    document.addEventListener("click", function (e) {
      if (openPopover && !openPopover.panel.contains(e.target)) closePopover();
      if (!$("#search").contains(e.target)) $("#searchResults").hidden = true;
    });
    $("#markAllRead").addEventListener("click", function (e) {
      e.stopPropagation();
      api.markAllNotificationsRead().then(renderNotifications);
    });

    // keys copy
    $("#keyList").addEventListener("click", function (e) {
      var btn = e.target.closest("[data-copy-key]");
      if (!btn) return;
      var k = state.keys.filter(function (x) { return x.id === btn.dataset.copyKey; })[0];
      copyText(k.mock_token).then(function () {
        btn.classList.add("is-done");
        btn.innerHTML = svgIcon("i-check", "icon--sm");
        toast(k.name + " copied to clipboard");
        setTimeout(function () { btn.classList.remove("is-done"); btn.innerHTML = svgIcon("i-copy", "icon--sm"); }, 1600);
      }, function () { toast("Couldn't access the clipboard", "error"); });
    });

    // sandbox toggle
    $("#sandboxToggle").addEventListener("change", function () {
      state.sandbox = this.checked;
      api.updatePreferences({ sandbox_mode: state.sandbox });
      renderCode();
      toast(state.sandbox ? "Sandbox mode on — requests use your test key" : "Sandbox mode off — samples now use your live key");
    });

    // range
    $("#rangeSelect").addEventListener("change", function () { loadUsage(this.value); });

    // code tabs (click + arrow keys)
    $("#codeTabs").addEventListener("click", function (e) {
      var t = e.target.closest(".tab");
      if (t) setLang(t.dataset.lang);
    });
    $("#codeTabs").addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var tabs = $$("#codeTabs .tab");
      var i = tabs.findIndex(function (t) { return t.dataset.lang === state.lang; });
      var next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      setLang(next.dataset.lang); next.focus();
    });

    $("#copyCode").addEventListener("click", function () {
      var k = currentKey();
      var text = state.samples[state.lang].replace(/\{\{KEY\}\}/g, k ? k.mock_token : "YOUR_API_KEY");
      var label = this.querySelector("span");
      copyText(text).then(function () {
        label.textContent = "Copied";
        toast("Code sample copied");
        setTimeout(function () { label.textContent = "Copy"; }, 1600);
      }, function () { toast("Couldn't access the clipboard", "error"); });
    });

    // run sandbox
    $("#runSandbox").addEventListener("click", function () {
      var btn = this;
      if (!state.sandbox) { toast("Turn on Sandbox Mode to send test requests safely", "error"); return; }
      btn.disabled = true;
      var original = btn.innerHTML;
      btn.innerHTML = "Sending request…";
      api.runSandboxRequest({ language: state.lang, endpoint: "payments.create" }).then(function (res) {
        btn.disabled = false; btn.innerHTML = original;
        toast(res.status + " OK · " + res.body.id + " · " + res.latency_ms + " ms");
        return api.completeOnboardingStep("first_request");
      }).then(function (steps) { renderSteps(steps, "first_request"); })
        .catch(function () { btn.disabled = false; btn.innerHTML = original; toast("Sandbox request failed", "error"); });
    });

    // search
    var input = $("#searchInput");
    var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
    $("#searchKbd").textContent = isMac ? "(⌘ + K)" : "(Ctrl + K)";
    input.addEventListener("input", function () {
      clearTimeout(searchTimer);
      var q = input.value;
      searchTimer = setTimeout(function () {
        api.search(q).then(function (r) { searchResults = r; searchActive = r.length ? 0 : -1; renderSearch(q); });
      }, 120);
    });
    input.addEventListener("focus", function () { if (input.value.trim()) renderSearch(input.value); });
    input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!searchResults.length) return;
        searchActive = (searchActive + (e.key === "ArrowDown" ? 1 : -1) + searchResults.length) % searchResults.length;
        renderSearch(input.value);
      } else if (e.key === "Enter") { e.preventDefault(); chooseResult(searchActive); }
      else if (e.key === "Escape") { input.value = ""; $("#searchResults").hidden = true; input.blur(); }
    });
    $("#searchResults").addEventListener("mousedown", function (e) {
      var item = e.target.closest(".search__item");
      if (item) { e.preventDefault(); chooseResult(+item.dataset.i); }
    });

    // tutorial modal
    var modal = $("#tutorialModal");
    tut.idleHtml = $("#tutorialStage").innerHTML;
    $("#tutorialBtn").addEventListener("click", openTutorial);
    modal.addEventListener("click", function (e) {
      if (e.target === modal || e.target.closest("[data-close]")) { closeTutorial(); return; }
      if (e.target.closest("#tutorialPlay")) { startTutorial(); return; }
      var w = e.target.closest("[data-walk]");
      if (!w) return;
      if (w.dataset.walk === "toggle") playTutorial(!tut.playing);
      else stepTutorial(w.dataset.walk === "next" ? 1 : -1);
    });

    // global keys
    document.addEventListener("keydown", function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); input.focus(); input.select(); }
      if (!modal.hidden && $("#tutorialStage .walk") && (e.key === "ArrowLeft" || e.key === "ArrowRight")) stepTutorial(e.key === "ArrowRight" ? 1 : -1);
      if (e.key === "Escape") {
        closePopover();
        if (!modal.hidden) closeTutorial();
        if (!$("#viewModal").hidden) closeView();
        if ($("#sidebar").classList.contains("is-open")) { setDrawer(false); $("#menuBtn").focus(); }
      }
    });

    // chart resize
    if ("ResizeObserver" in window) {
      var raf;
      new ResizeObserver(function () { cancelAnimationFrame(raf); raf = requestAnimationFrame(renderChart); }).observe($("#usageChart"));
    } else {
      window.addEventListener("resize", renderChart);
    }

    $("#year").textContent = new Date().getFullYear();
  }

  /* ---------------- init ---------------- */
  function init() {
    bind();

    api.getCurrentUser().then(renderUser);
    api.getNotifications().then(renderNotifications);
    api.getOnboarding().then(function (s) { renderSteps(s); });
    api.getServiceStatus().then(renderStatus);

    var ready = Promise.all([api.getPreferences(), api.getApiKeys(), api.getCodeSamples()]).then(function (res) {
      state.sandbox = !!res[0].sandbox_mode;
      $("#sandboxToggle").checked = state.sandbox;
      renderKeys(res[1]);
      state.samples = res[2];
      setLang(res[0].default_code_language || "curl");
      if (res[0].default_usage_range) $("#rangeSelect").value = res[0].default_usage_range;
      loadUsage($("#rangeSelect").value);
    }).catch(function () { toast("Failed to load dashboard data", "error"); });

    ready.then(api.getSession).then(function (s) {
      if (s && !s.signed_in) openView("signedout");
      else routeHash();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
