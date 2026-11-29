/* Small presentational pieces shared by several components. */

export function MethodTag({ method }) {
  return <span className={"search__tag search__tag--" + method.toLowerCase()}>{method}</span>;
}

export function KeyBadge({ apiKey }) {
  if (apiKey.status !== "active") return <span className="badge badge--revoked">{apiKey.status}</span>;
  return apiKey.environment === "live"
    ? <span className="badge badge--active"><span className="dot dot--green"></span>Active</span>
    : <span className="badge badge--test">Test Mode</span>;
}

/** Renders text with `backtick` spans as <code>. */
export function InlineCode({ text }) {
  return text.split(/`([^`]+)`/g).map((part, i) => (i % 2 ? <code key={i}>{part}</code> : part));
}

export function Skeleton() {
  return <div className="skeleton skeleton--row"></div>;
}
