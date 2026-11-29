import { useEffect } from "react";
import { bdDigits, cx, displayPhone, initials, money } from "../../../lib/format.js";
import { useAnimatedNumber } from "../../../hooks/useAnimatedNumber.js";
import LogoTile from "../../common/LogoTile.jsx";

export const STATUS = {
  pending: { label: "Pending", note: "Request sent" },
  accepted: { label: "Accepted", note: "Approving payment" },
  paid: { label: "Paid", note: "Received" },
  declined: { label: "Declined", note: "Request declined" },
  expired: { label: "Expired", note: "Request expired" },
};
const C = 2 * Math.PI * 50;

function TrackRow({ m, index, provider, justPaid, remindDisabled, onRemind }) {
  const s = STATUS[m.status] || STATUS.pending;
  return (
    <li className={cx("gt", "is-" + m.status, justPaid && "just-paid")} data-id={m.id} style={{ "--i": index }}>
      <span className={`gt__avatar av-${index % 6}`}>{initials(m.name)}<span className="gt__badge"><svg><use href="#i-check" /></svg></span></span>
      <div className="gt__who">
        <strong>{m.name}</strong>
        <span>{displayPhone(bdDigits(m.phone))}</span>
      </div>
      <div className="gt__provider"><LogoTile provider={provider} className="gt__logo" /><span>{provider ? provider.name : m.provider_code}</span></div>
      <div className="gt__amount"><small>Requested</small><strong>{money(m.share_minor)}</strong></div>
      <div className="gt__state">
        <span className="gt__chip" aria-label={`${m.name}: ${s.label}`}><i className={`dot dot--${m.status}`}></i>{s.label}<small>{s.note}</small></span>
        <span className="gt__timeline" aria-hidden="true"><i></i><b></b><i></i><b></b><i></i></span>
      </div>
      <button type="button" className="gt__remind btn-sm" disabled={remindDisabled} onClick={() => onRemind(m)}><svg><use href="#i-bell" /></svg>Remind</button>
    </li>
  );
}

/** Group tracking summary: progress ring, totals and per-contributor status rows. */
export default function GroupTracker({ group, provider, justPaid, remindDisabled, onRemind }) {
  const [collectedRef, animateCollected, setCollected] = useAnimatedNumber();
  const [remainingRef, animateRemaining, setRemaining] = useAnimatedNumber();

  const t = group?.total_minor || 0;
  const collected = group?.collected_minor || 0;
  const paidCount = group ? group.members.filter((m) => m.status === "paid").length : 0;
  const pct = t ? Math.round((collected / t) * 100) : 0;

  useEffect(() => { setCollected(0); setRemaining(0); }, [setCollected, setRemaining]);
  useEffect(() => {
    if (!group) return;
    animateCollected(collected, { duration: 700 });
    animateRemaining(t - collected, { duration: 700 });
  }, [group]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <div className={cx("gsum", group && collected >= t && "is-full")}>
        <div className="gsum__ring">
          <svg viewBox="0 0 120 120">
            <defs><linearGradient id="ring-progress" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3c8bff" /><stop offset="1" stopColor="#16a34a" /></linearGradient></defs>
            <circle cx="60" cy="60" r="50" className="gsum__track" />
            <circle cx="60" cy="60" r="50" className="gsum__bar" id="gRingBar" style={group ? { strokeDasharray: C, strokeDashoffset: C * (1 - pct / 100) } : undefined} />
          </svg>
          <div className="gsum__pct"><strong id="gPct">{pct + "%"}</strong><small>collected</small></div>
        </div>
        <dl className="gsum__stats">
          <div><dt>Total Payment</dt><dd id="gTotal">{money(t)}</dd></div>
          <div className="is-green"><dt>Collected</dt><dd id="gCollected" ref={collectedRef}></dd></div>
          <div className="is-amber"><dt>Remaining</dt><dd id="gRemaining" ref={remainingRef}></dd></div>
          <div><dt>Contributors</dt><dd id="gPeople">{group ? <>{group.members.length + " "}<small>{`· ${paidCount} paid`}</small></> : 0}</dd></div>
        </dl>
      </div>

      <div className="gstatus-legend">
        <span><i className="dot dot--pending"></i>Pending — request sent</span>
        <span><i className="dot dot--accepted"></i>Accepted</span>
        <span><i className="dot dot--paid"></i>Paid</span>
      </div>

      <ul className="gtrack" id="gTrack" aria-live="polite">
        {group?.members.map((m, i) => (
          <TrackRow
            key={m.id}
            m={m}
            index={i}
            provider={provider(m.provider_code)}
            justPaid={justPaid.has(m.id)}
            remindDisabled={remindDisabled.has(m.id)}
            onRemind={onRemind}
          />
        ))}
      </ul>
    </>
  );
}
