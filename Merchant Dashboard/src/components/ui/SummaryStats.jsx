/** Row of `.payment-method-stat` cards used by Refunds, Reconciliation and Payment Management. */
export default function SummaryStats({ id, stats }) {
  return (
    <div className="payment-method-summary" id={id} aria-live="polite">
      {stats.map((s) => (
        <article key={s.label} className="card payment-method-stat">
          <span className="eyebrow">{s.label}</span><strong>{s.value}</strong><span className="muted">{s.hint}</span>
        </article>
      ))}
    </div>
  );
}
