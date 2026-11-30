import Icon from './Icon.jsx';

/** KPI-style summary tile used at the top of every module page. */
export default function SummaryCard({ icon, color, label, value, note }) {
  return (
    <article className="merchant-summary-card">
      <span className={`merchant-summary-icon merchant-summary-icon--${color}`}><Icon name={icon} /></span>
      <div><small>{label}</small><strong>{value}</strong>{note != null && <span>{note}</span>}</div>
    </article>
  );
}
