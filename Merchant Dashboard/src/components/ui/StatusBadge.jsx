/** Coloured status pill: <span class="status status--{tone}">label</span>. */
export default function StatusBadge({ tone, children, className = "", id }) {
  return <span id={id} className={`status${tone ? ` status--${tone}` : ""}${className ? ` ${className}` : ""}`}>{children}</span>;
}
