import Icon from '../../components/common/Icon.jsx';

const ACTIONS = [
  { page: 'merchants', color: 'blue', icon: 'users', label: 'Add New Merchant' },
  { page: 'providers', color: 'violet', icon: 'server', label: 'Add Payment Provider' },
  { page: 'transactions', color: 'red', icon: 'excl', label: 'View Failed Transactions' },
  { page: 'approvals', color: 'amber', icon: 'clock', label: 'View Pending Approvals' },
];

/** Shortcut link tile, also used on the Settings page. */
export function QuickAction({ page, color, icon, label, arrowClassName }) {
  return (
    <a className="quick-action" href={`#${page}`}>
      <span className={`quick-action__icon quick-action__icon--${color}`}><Icon name={icon} /></span>
      <span>{label}</span>
      <Icon name="arrow" className={arrowClassName} />
    </a>
  );
}

export default function QuickActions() {
  return (
    <article className="card quick-actions-card" aria-labelledby="quickActionsTitle">
      <header className="card__head">
        <h2 id="quickActionsTitle"><Icon name="plus" className="h-ico h-ico--violet" />Quick Actions</h2>
      </header>
      <div className="quick-actions">
        {ACTIONS.map((action) => <QuickAction key={action.page} {...action} arrowClassName="quick-action__arrow" />)}
      </div>
    </article>
  );
}
