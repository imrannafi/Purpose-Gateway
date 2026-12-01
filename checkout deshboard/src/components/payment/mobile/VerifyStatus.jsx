import LogoTile from "../../common/LogoTile.jsx";

/** Step 4 of mobile banking: verification progress with per-stage checklist. */
export default function VerifyStatus({ provider, status, onRetry }) {
  const { title = "Connecting to secure gateway…", text = "Please don't close this window.", state, items = [] } = status || {};
  return (
    <div className="verify">
      <div className={"verify__orb" + (state ? " is-" + state : "")} id="verifyOrb">
        <span className="verify__ring"></span>
        <span className="verify__ring verify__ring--2"></span>
        <span className="verify__logo" id="verifyLogo">{provider && <LogoTile provider={provider} className="verify__tile" />}</span>
      </div>
      <h4 id="verifyTitle">{title}</h4>
      <p id="verifyText">{text}</p>
      <ul className="verify__list" id="verifyList">
        {items.map((it, i) => (
          <li key={i} className={"is-" + it.state}>
            <span className="verify__icon">
              {it.state === "done" ? <svg><use href="#i-check" /></svg> : it.state === "fail" ? <svg><use href="#i-x" /></svg> : null}
            </span>
            {it.label}
          </li>
        ))}
      </ul>
      <button type="button" className="btn-ghost" id="verifyRetry" hidden={state !== "fail"} onClick={onRetry}>
        <svg><use href="#i-arrow-left" /></svg>Try again
      </button>
    </div>
  );
}
