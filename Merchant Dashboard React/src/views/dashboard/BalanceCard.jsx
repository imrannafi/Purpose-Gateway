import { useEffect } from "react";
import { money } from "../../lib/format.js";
import { useAppData } from "../../context/AppDataContext.jsx";
import { useActions } from "../../context/ActionsContext.jsx";
import Icon from "../../components/ui/Icon.jsx";

function WalletArt() {
  return (
    <svg className="balance__art" viewBox="0 0 220 190" aria-hidden="true">
      <defs>
        <linearGradient id="wBody" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#6d9bff" /><stop offset=".55" stopColor="#2f62f0" /><stop offset="1" stopColor="#1b3fb8" /></linearGradient>
        <linearGradient id="wFlap" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8fb3ff" /><stop offset="1" stopColor="#3a6cf5" /></linearGradient>
        <linearGradient id="wCard" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#7dd3fc" /><stop offset="1" stopColor="#38bdf8" /></linearGradient>
        <radialGradient id="coin" cx=".35" cy=".3" r=".8"><stop offset="0" stopColor="#ffe58a" /><stop offset=".6" stopColor="#f6b51e" /><stop offset="1" stopColor="#d48a06" /></radialGradient>
        <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#3b82f6" stopOpacity=".55" /><stop offset="1" stopColor="#3b82f6" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="112" cy="110" rx="100" ry="70" fill="url(#glow)" />
      <ellipse cx="112" cy="120" rx="96" ry="30" fill="none" stroke="#60a5fa" strokeOpacity=".55" strokeWidth="2" transform="rotate(-12 112 120)" />
      <g transform="rotate(-10 110 100)">
        <rect x="58" y="42" width="96" height="40" rx="8" fill="url(#wCard)" opacity=".9" />
        <rect x="48" y="52" width="122" height="96" rx="20" fill="url(#wBody)" />
        <rect x="48" y="52" width="122" height="96" rx="20" fill="none" stroke="#a5c4ff" strokeOpacity=".5" />
        <path d="M118 84h52v40h-52a20 20 0 0 1 0-40z" fill="url(#wFlap)" />
        <circle cx="124" cy="104" r="8" fill="#e8f0ff" /><circle cx="124" cy="104" r="4" fill="#2f62f0" />
      </g>
      <g><circle cx="182" cy="38" r="20" fill="url(#coin)" /><circle cx="182" cy="38" r="14" fill="none" stroke="#fff3c4" strokeOpacity=".7" strokeWidth="2" /><text x="182" y="45" textAnchor="middle" fontSize="18" fontWeight="800" fill="#fff8dc">৳</text></g>
      <g><circle cx="46" cy="160" r="18" fill="url(#coin)" /><circle cx="46" cy="160" r="12" fill="none" stroke="#fff3c4" strokeOpacity=".7" strokeWidth="2" /><text x="46" y="166" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff8dc">৳</text></g>
    </svg>
  );
}

export default function BalanceCard() {
  const { ready, balance, loadBalance, hideBalance, toggleHideBalance, reportInitError } = useAppData();
  const { openWithdraw } = useActions();

  useEffect(() => { if (ready) loadBalance().catch(reportInitError); }, [ready, loadBalance, reportInitError]);

  const amount = !balance ? "৳ 0.00" : hideBalance ? "৳ ••••••" : money(balance.available_minor, true);
  const pending = !balance || hideBalance ? "" : balance.pending_minor ? `${money(balance.pending_minor, true)} pending settlement` : "";

  return (
    <article className="card balance" aria-labelledby="balTitle">
      <div className="balance__body">
        <h2 className="balance__title" id="balTitle">Available Balance
          <button className="icon-btn icon-btn--ghost" id="toggleBalance" aria-label={hideBalance ? "Show balance" : "Hide balance"} aria-pressed={String(hideBalance)} onClick={toggleHideBalance}><Icon id={hideBalance ? "i-eye-off" : "i-eye"} /></button>
        </h2>
        <p className="balance__amount" id="balAmount">{amount}</p>
        <p className="balance__pending" id="balPending">{pending}</p>
        <button className="btn btn--primary" onClick={openWithdraw}>Withdraw <Icon id="i-send" /></button>
      </div>
      <WalletArt />
    </article>
  );
}
