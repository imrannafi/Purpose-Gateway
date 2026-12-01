/* Group payment: contributors (name, mobile number, provider, share) each get
   their own provider payment request; statuses are tracked individually. */
import { useEffect, useRef, useState } from "react";
import { useCheckout } from "../../../context/CheckoutContext.jsx";
import { bdDigits, cx, isBdMobile, money, toMinor } from "../../../lib/format.js";
import { useLatest } from "../../../hooks/useLatest.js";
import { useReplay } from "../../../hooks/useReplay.js";
import PayButton from "../../common/PayButton.jsx";
import View from "../../common/View.jsx";
import ContributorRow from "./ContributorRow.jsx";
import GroupTracker from "./GroupTracker.jsx";

const MAX = 10, MIN = 2, POLL_MS = 1200;
const SETUP_SUBTITLE = "Add contributors — each gets their own payment request";
const shareText = (minor) => (minor / 100).toFixed(2).replace(/\.00$/, "");

export default function GroupPanel({ active, showSeq }) {
  const { api, sessionRef, order, user, providers, provider, toast, onPaid, setGroupLocked } = useCheckout();
  const panelRef = useRef(null);
  const nameRefs = useRef({});
  const keySeq = useRef(0);
  const groupRef = useRef(null);      // live group (null when none / cancelled)
  const pollTimer = useRef(null);
  const seenPaid = useRef(new Set());
  const cancelTimer = useRef(null);
  const focusLast = useRef(false);

  const [contribs, setContribs] = useState([]);
  const [splitType, setSplitType] = useState("equal");
  const [fieldErrors, setFieldErrors] = useState({}); // key → { name, phone, provider, amount }
  const [setupError, setSetupError] = useState("");
  const [trackError, setTrackError] = useState("");
  const [openPicker, setOpenPicker] = useState(null);
  const [view, setView] = useState({ name: "setup", dir: "forward" });
  const [snapshot, setSnapshot] = useState(null); // last group snapshot shown in the tracker
  const [justPaid, setJustPaid] = useState(() => new Set());
  const [remindDisabled, setRemindDisabled] = useState(() => new Set());
  const [sending, setSending] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [shakeSend, setShakeSend] = useState(0);
  const [shakeComplete, setShakeComplete] = useState(0);
  const [cancelArmed, setCancelArmed] = useState(false);

  const panelEnter = useReplay(panelRef, "enter-forward", showSeq);
  const total = order?.total_minor || 0;
  const live = useLatest({ total, splitType, contribs, providers, user });

  const newRow = (o = {}) => ({ key: ++keySeq.current, name: "", digits: "", provider: "", share_minor: 0, shareText: "0", ...o });

  /* ================= Setup ================= */
  /** Equal split (remainder to the first row) and fresh amount inputs — the original renderSetup(). */
  const rebuild = (rows, split = live.current.splitType) => {
    let out = rows;
    if (split === "equal" && rows.length) {
      const n = rows.length, t = live.current.total;
      const base = Math.floor(t / n), rem = t - base * n;
      out = rows.map((c, i) => ({ ...c, share_minor: base + (i === 0 ? rem : 0) }));
    }
    setFieldErrors({});
    setOpenPicker(null);
    return out.map((c) => ({ ...c, shareText: shareText(c.share_minor) }));
  };
  const renderSetup = (rows = live.current.contribs, split) => setContribs(rebuild(rows, split));

  const initRows = () => {
    const u = live.current.user || {};
    const ps = live.current.providers;
    return [
      newRow({ name: u.full_name || "", digits: bdDigits(u.phone || ""), provider: ps[0]?.code || "" }),
      newRow({ provider: ps[1]?.code || ps[0]?.code || "" }),
    ];
  };

  // Panel opened: start (or refresh) the setup unless a group is already running.
  useEffect(() => {
    if (!showSeq || groupRef.current) return;
    renderSetup(live.current.contribs.length ? live.current.contribs : initRows());
  }, [showSeq]); // eslint-disable-line react-hooks/exhaustive-deps

  // Order total changed (coupon): re-split.
  useEffect(() => {
    if (!groupRef.current && live.current.contribs.length) renderSetup();
  }, [total]); // eslint-disable-line react-hooks/exhaustive-deps

  // Focus the new row's name after "Add contributor".
  useEffect(() => {
    if (!focusLast.current) return;
    focusLast.current = false;
    const last = contribs[contribs.length - 1];
    if (last) nameRefs.current[last.key]?.focus();
  }, [contribs]);

  // Close provider pickers on outside click.
  useEffect(() => {
    const onDoc = (e) => { if (!e.target.closest(".pp")) setOpenPicker(null); };
    document.addEventListener("click", onDoc);
    return () => document.removeEventListener("click", onDoc);
  }, []);

  const clearFieldError = (key, field) =>
    setFieldErrors((fe) => (fe[key]?.[field] ? { ...fe, [key]: { ...fe[key], [field]: false } } : fe));

  const onRowChange = (key, k, value) => {
    setSetupError("");
    if (k === "name") clearFieldError(key, "name");
    if (k === "phone") clearFieldError(key, "phone");
    if (k === "share") clearFieldError(key, "amount");
    setContribs((rows) => rows.map((c) => {
      if (c.key !== key) return c;
      if (k === "name") return { ...c, name: value };
      if (k === "phone") return { ...c, digits: bdDigits(value) };
      return { ...c, shareText: value, share_minor: Math.max(0, toMinor(value)) };
    }));
  };

  const onRemove = (key) => renderSetup(contribs.filter((c) => c.key !== key));

  const onAdd = () => {
    if (contribs.length >= MAX) return;
    const used = new Set(contribs.map((c) => c.provider));
    const next = providers.find((p) => !used.has(p.code)) || providers[0];
    focusLast.current = true;
    renderSetup([...contribs, newRow({ provider: next?.code || "" })]);
  };

  const onSplitChange = (value) => {
    setSplitType(value);
    renderSetup(contribs, value);
  };

  const onPickProvider = (key, code) => {
    setContribs((rows) => rows.map((c) => (c.key === key ? { ...c, provider: code } : c)));
    clearFieldError(key, "provider");
    setSetupError("");
    setOpenPicker(null);
  };

  const validate = () => {
    if (contribs.length < MIN) { setFieldErrors({}); return "Add at least two contributors."; }
    const fe = {};
    const flag = (key, field) => { fe[key] = { ...fe[key], [field]: true }; };
    let msg = "";
    const seen = new Set();
    contribs.forEach((c) => {
      if (!c.name.trim()) { flag(c.key, "name"); msg = msg || "Enter a name for every contributor."; }
      if (!isBdMobile(c.digits)) { flag(c.key, "phone"); msg = msg || "Enter a valid 11-digit mobile number (01XXX-XXXXXX) for every contributor."; }
      if (!c.provider) { flag(c.key, "provider"); msg = msg || "Choose a mobile banking provider for every contributor."; }
      if (c.share_minor <= 0) { flag(c.key, "amount"); msg = msg || "Every contributor's amount must be greater than zero."; }
      const id = c.digits + "|" + c.provider;
      if (c.digits && c.provider && seen.has(id)) { flag(c.key, "phone"); msg = msg || "The same number is listed twice with the same provider."; }
      seen.add(id);
    });
    setFieldErrors(fe);
    if (msg) return msg;
    const sum = contribs.reduce((a, c) => a + c.share_minor, 0);
    if (sum !== total) return `The amounts must add up to ${money(total)}. ${sum < total ? money(total - sum) + " is still unassigned." : money(sum - total) + " too much is assigned."}`;
    return "";
  };

  /* ================= Tracking ================= */
  const stopPolling = () => { clearInterval(pollTimer.current); pollTimer.current = null; };
  useEffect(() => () => { stopPolling(); clearTimeout(cancelTimer.current); }, []);

  /** Apply a group snapshot: flash + toast newly paid contributors, stop polling once funded. */
  const applySnapshot = (g, first = false) => {
    groupRef.current = g;
    setSnapshot(g);
    g.members.forEach((m) => {
      if (m.status === "paid" && !seenPaid.current.has(m.id)) {
        seenPaid.current.add(m.id);
        setJustPaid((s) => new Set(s).add(m.id));
        setTimeout(() => setJustPaid((s) => { const n = new Set(s); n.delete(m.id); return n; }), 1600);
        if (!first) toast(`${m.name} paid ${money(m.share_minor)}`);
      }
    });
    if (g.collected_minor >= g.total_minor) stopPolling();
  };

  const startPolling = () => {
    stopPolling();
    pollTimer.current = setInterval(async () => {
      if (!groupRef.current) return stopPolling();
      try {
        applySnapshot(await api.getGroupPayment(groupRef.current.id));
      } catch (_) { /* keep polling; transient network errors are fine */ }
    }, POLL_MS);
  };

  const sendRequests = async () => {
    const msg = validate();
    setSetupError(msg);
    if (msg) { setShakeSend((n) => n + 1); return; }
    setSending(true);
    try {
      const g = await api.createGroupPayment({
        checkout_session_id: sessionRef.current.id,
        order_id: order.id,
        split_type: splitType,
        contributors: contribs.map((c) => ({ name: c.name.trim(), phone: "+880" + c.digits, provider_code: c.provider, share_minor: c.share_minor })),
      });
      seenPaid.current = new Set();
      setGroupLocked(true);
      setView({ name: "track", dir: "forward" });
      applySnapshot(g, true);
      if (g.collected_minor < g.total_minor) startPolling();
      toast(`Payment requests sent to ${g.members.length} contributors`);
    } catch (err) {
      setSetupError(err.message || "Couldn't send the requests. Please try again.");
      setShakeSend((n) => n + 1);
    } finally {
      setSending(false);
    }
  };

  const onRemind = async (m) => {
    if (!groupRef.current) return;
    setRemindDisabled((s) => new Set(s).add(m.id));
    try { await api.remindGroupMember(groupRef.current.id, m.id); toast(`Reminder sent to ${m.name || "contributor"}`); }
    catch (err) { toast(err.message); }
    setTimeout(() => setRemindDisabled((s) => { const n = new Set(s); n.delete(m.id); return n; }), 4000);
  };

  const complete = async () => {
    setTrackError("");
    setCompleting(true);
    const g = groupRef.current;
    try {
      const payment = await api.completeGroupPayment(g.id);
      onPaid({ payment, method: "group", detail: `${payment.contributors || g.members.length} contributors · ${payment.group_share_code || g.share_code}` });
    } catch (err) {
      setTrackError(err.message || "Couldn't complete the payment. Please try again.");
      setShakeComplete((n) => n + 1);
    } finally {
      setCompleting(false);
    }
  };

  const cancel = async () => {
    if (!cancelArmed) {
      setCancelArmed(true);
      cancelTimer.current = setTimeout(() => { cancelTimer.current = null; setCancelArmed(false); }, 3500);
      return;
    }
    clearTimeout(cancelTimer.current); cancelTimer.current = null;
    setCancelArmed(false);
    stopPolling();
    try { await api.cancelGroupPayment(groupRef.current.id); } catch (_) { /* ignore */ }
    groupRef.current = null;
    setGroupLocked(false);
    toast("All payment requests were cancelled");
    setView({ name: "setup", dir: "back" });
    renderSetup();
  };

  /* ================= Render ================= */
  const tracking = view.name === "track";
  const custom = splitType === "custom";
  const sum = contribs.reduce((a, c) => a + c.share_minor, 0);
  const diff = total - sum;
  const g = snapshot;
  const paidCount = g ? g.members.filter((m) => m.status === "paid").length : 0;
  const funded = !!g && g.collected_minor >= g.total_minor;

  return (
    <div className={cx("panel", panelEnter)} data-panel="group" id="groupPanel" hidden={!active} ref={panelRef}>
      <div className="panel__head">
        <span className="panel__icon"><svg><use href="#i-users" /></svg></span>
        <div>
          <h3>Group Payment</h3>
          <p id="groupSubtitle">{tracking ? "Track each contributor's payment in real time" : SETUP_SUBTITLE}</p>
        </div>
        <span className="mfs-count" id="groupCount">
          {tracking && g ? `${paidCount}/${g.members.length} paid` : contribs.length ? `${contribs.length} contributors` : ""}
        </span>
      </div>

      {/* Setup */}
      <View active={!tracking} dir={view.dir} className="sub" data-group-view="setup">
        <div className="split-toggle" role="radiogroup" aria-label="Split type">
          <label><input type="radio" name="splitType" value="equal" checked={splitType === "equal"} onChange={() => onSplitChange("equal")} /><span>Split equally</span></label>
          <label><input type="radio" name="splitType" value="custom" checked={splitType === "custom"} onChange={() => onSplitChange("custom")} /><span>Custom amounts</span></label>
        </div>
        <ul className="contribs" id="contribs">
          {!tracking && contribs.map((c, i) => (
            <ContributorRow
              key={c.key}
              ref={(el) => { nameRefs.current[c.key] = el; }}
              row={c}
              index={i}
              providers={providers}
              custom={custom}
              canRemove={contribs.length > MIN}
              errors={fieldErrors[c.key]}
              pickerOpen={openPicker === c.key}
              onChange={onRowChange}
              onRemove={onRemove}
              onTogglePicker={(key) => setOpenPicker((o) => (o === key ? null : key))}
              onPickProvider={onPickProvider}
              onClosePicker={() => setOpenPicker(null)}
            />
          ))}
        </ul>
        <button type="button" className="add-member" id="addContrib" disabled={contribs.length >= MAX} onClick={onAdd}><svg><use href="#i-plus" /></svg>Add contributor</button>
        <div className="split-summary" id="splitSummary">
          {contribs.length > 0 && (
            <>
              <span>Contributors <b>{contribs.length}</b></span>
              <span>Assigned <b>{money(sum)}</b> of <b>{money(total)}</b></span>
              {diff === 0
                ? <span className="good"><svg><use href="#i-check" /></svg>Split matches total</span>
                : <span className="bad">{diff > 0 ? money(diff) + " left to assign" : money(-diff) + " over total"}</span>}
            </>
          )}
        </div>
        <PayButton id="sendRequests" icon="i-send" label="Send payment requests" loading={sending} loadingLabel="Sending requests…" shake={shakeSend} onClick={sendRequests} />
        <p className="form-error" role="alert">{setupError}</p>
      </View>

      {/* Tracking */}
      <View active={tracking} dir={view.dir} className="sub" data-group-view="track">
        <GroupTracker group={g} provider={provider} justPaid={justPaid} remindDisabled={remindDisabled} onRemind={onRemind} />

        <PayButton
          id="groupComplete"
          className={funded ? "is-ready" : undefined}
          label={!g ? "Waiting for contributors…" : funded ? `Complete Payment ${money(g.total_minor)}` : `Waiting for contributors… ${money(g.total_minor - g.collected_minor)} left`}
          loading={completing}
          loadingLabel="Completing payment…"
          shake={shakeComplete}
          disabled={!funded}
          onClick={complete}
        />
        <button type="button" className={cx("link-btn link-btn--danger", cancelArmed && "is-armed")} id="groupCancel" onClick={cancel}>
          <svg><use href="#i-x" /></svg>{cancelArmed ? "Click again to cancel all requests" : "Cancel all requests"}
        </button>
        <p className="form-error" role="alert">{trackError}</p>
      </View>
    </div>
  );
}
