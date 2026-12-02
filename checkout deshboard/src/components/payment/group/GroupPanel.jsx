/* Group payment: split the order equally between you and 1–4 friends. Everyone
   gets a private link and pays their share with any mobile banking provider.
   The order is paid once every share is collected (verified by the server). */
import { useRef, useState } from "react";
import { useCheckout } from "../../../context/CheckoutContext.jsx";
import { cx, money } from "../../../lib/format.js";
import { useReplay } from "../../../hooks/useReplay.js";
import PayButton from "../../common/PayButton.jsx";

const MAX_FRIENDS = 4;
const emptyFriend = () => ({ name: "", phone: "" });

/** Same split as the server: whole taka each, the organizer absorbs the remainder. */
function previewShares(total, n) {
  const each = Math.floor(total / n / 100) * 100;
  return [total - each * (n - 1), ...Array(n - 1).fill(each)];
}

export default function GroupPanel({ active, showSeq }) {
  const { group } = useCheckout();
  const panelRef = useRef(null);
  const panelEnter = useReplay(panelRef, "enter-forward", showSeq);
  return (
    <div className={cx("panel", panelEnter)} data-panel="group" hidden={!active} ref={panelRef}>
      <div className="panel__head">
        <span className="panel__icon"><svg><use href="#i-users" /></svg></span>
        <div>
          <h3>Group Payment</h3>
          <p>{group ? "Everyone pays their share with mobile banking" : "Split this order with friends"}</p>
        </div>
      </div>
      {group ? <Tracker /> : <CreateForm />}
    </div>
  );
}

function CreateForm() {
  const { payment, createGroup } = useCheckout();
  const [organizer, setOrganizer] = useState("");
  const [friends, setFriends] = useState([emptyFriend()]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(0);
  const total = payment?.amount_minor || 0;
  const shares = previewShares(total, friends.length + 1);
  const tooSmall = shares.some((s) => s < 1000);

  const setFriend = (i, patch) => setFriends((f) => f.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!organizer.trim()) { setError("Enter your name."); setShake((n) => n + 1); return; }
    const bad = friends.findIndex((f) => !f.name.trim() || !/^(\+?880|0)?1[3-9]\d{8}$/.test(f.phone.replace(/[\s-]/g, "")));
    if (bad >= 0) { setError(`Enter a name and a valid mobile number for friend ${bad + 1}.`); setShake((n) => n + 1); return; }
    setLoading(true);
    try {
      await createGroup(organizer.trim(), friends.map((f) => ({ name: f.name.trim(), phone: f.phone })));
    } catch (err) {
      setError(err.message);
      setShake((n) => n + 1);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="group-form" onSubmit={submit} noValidate>
      <div className="group-row group-row--you">
        <span className="group-row__avatar">You</span>
        <input className="group-input" placeholder="Your name" value={organizer} onChange={(e) => setOrganizer(e.target.value)} autoComplete="name" aria-label="Your name" />
        <span className="group-row__share">{money(shares[0])}</span>
      </div>
      {friends.map((f, i) => (
        <div className="group-row" key={i}>
          <span className="group-row__avatar">{i + 1}</span>
          <input className="group-input" placeholder="Friend's name" value={f.name} onChange={(e) => setFriend(i, { name: e.target.value })} aria-label={`Friend ${i + 1} name`} />
          <input className="group-input group-input--phone" placeholder="01XXXXXXXXX" inputMode="tel" value={f.phone} onChange={(e) => setFriend(i, { phone: e.target.value })} aria-label={`Friend ${i + 1} mobile number`} />
          <span className="group-row__share">{money(shares[i + 1])}</span>
          <button type="button" className="group-row__remove" aria-label={`Remove friend ${i + 1}`} disabled={friends.length === 1}
            onClick={() => setFriends((x) => x.filter((_, j) => j !== i))}><svg><use href="#i-x" /></svg></button>
        </div>
      ))}
      <button type="button" className="btn-sm" disabled={friends.length >= MAX_FRIENDS} onClick={() => setFriends((x) => [...x, emptyFriend()])}>
        <svg><use href="#i-plus" /></svg>Add friend
      </button>
      <p className="hint">
        <svg><use href="#i-shield-o" /></svg>
        <span>The total ({money(total)}) is split equally. Each person gets a private link and pays with any mobile banking provider. The order is paid once everyone has paid.</span>
      </p>
      {tooSmall && <p className="form-error" role="alert">Each share must be at least ৳10. Remove a friend.</p>}
      <PayButton type="submit" icon="i-send" label={`Split between ${friends.length + 1} people`} loading={loading} loadingLabel="Creating share links…" shake={shake} disabled={tooSmall} />
      <p className="form-error" role="alert">{error}</p>
    </form>
  );
}

function Tracker() {
  const { group, cancelGroup, toast } = useCheckout();
  const [busy, setBusy] = useState(false);
  const pct = Math.round((group.collected_minor / group.total_minor) * 100);
  const paidCount = group.members.filter((m) => m.status === "paid").length;
  const you = group.members.find((m) => m.is_organizer);

  const copy = async (m) => {
    try { await navigator.clipboard.writeText(m.share_url); toast(`Link for ${m.name} copied`); } catch { toast(m.share_url); }
  };
  const cancel = async () => {
    setBusy(true);
    try { await cancelGroup(); } catch (e) { toast(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="group-tracker">
      <div className="group-progress">
        <div className="group-progress__top">
          <span><b>{money(group.collected_minor)}</b> of {money(group.total_minor)} collected</span>
          <span>{paidCount}/{group.members.length} paid</span>
        </div>
        <div className="group-progress__bar"><span style={{ width: `${pct}%` }} /></div>
        <small>Group {group.share_code} · updates automatically</small>
      </div>

      <ul className="group-members">
        {group.members.map((m) => (
          <li key={m.share_url} className={m.status === "paid" ? "is-paid" : undefined}>
            <span className="group-row__avatar">{m.is_organizer ? "You" : m.name.slice(0, 1).toUpperCase()}</span>
            <span className="group-members__who">
              <strong>{m.is_organizer ? `${m.name} (you)` : m.name}</strong>
              <small>{m.phone_masked ?? "Organizer"} · {money(m.share_minor)}</small>
            </span>
            {m.status === "paid" ? (
              <span className="group-pill is-paid"><svg><use href="#i-check" /></svg>Paid</span>
            ) : m.is_organizer ? (
              <a className="btn-sm btn-sm--primary" href={m.share_url}>Pay my share</a>
            ) : (
              <button type="button" className="btn-sm" onClick={() => copy(m)}><svg><use href="#i-copy" /></svg>Copy link</button>
            )}
          </li>
        ))}
      </ul>

      <p className="hint">
        <svg><use href="#i-send" /></svg>
        <span>Send each friend their link (for the demo, open it in another tab or on a phone). {you?.status !== "paid" && "Pay your own share with “Pay my share”."}</span>
      </p>
      {group.collected_minor === 0 && (
        <button type="button" className="link-btn" onClick={cancel} disabled={busy}>
          <svg><use href="#i-arrow-left" /></svg>{busy ? "Cancelling…" : "Cancel group and pay another way"}
        </button>
      )}
    </div>
  );
}
