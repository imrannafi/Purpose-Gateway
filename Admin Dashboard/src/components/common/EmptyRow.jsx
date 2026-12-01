/** Full-width table row shown when a table has no records. */
export default function EmptyRow({ colSpan, children, className = 'merchant-empty-cell' }) {
  return <tr><td className={className} colSpan={colSpan}>{children}</td></tr>;
}
