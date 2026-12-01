import { STATUS_LABEL, dateTime, moneyTight } from "../lib/format.js";
import { usePopover } from "../context/PopoverContext.jsx";
import { ROW_MENU_KEY } from "./layout/RowMenu.jsx";
import Icon from "./ui/Icon.jsx";
import LogoMark from "./ui/LogoMark.jsx";
import StatusBadge from "./ui/StatusBadge.jsx";

export function MethodCell({ t }) {
  return (
    <span className="method">
      <span className={"method__logo " + (t.provider_code === "visa" ? "method__logo--visa" : "")}><LogoMark code={t.provider_code} /></span>
      {t.provider_name}
    </span>
  );
}

export function TransactionRow({ t }) {
  const { open, trigger, toggle } = usePopover(ROW_MENU_KEY);
  const expanded = open && trigger && trigger.dataset.row === t.public_id;
  return (
    <tr>
      <td className="td-id" data-col="id">#{t.public_id}</td>
      <td data-col="customer">{t.customer_name}</td>
      <td className="td-amount" data-col="amount">{moneyTight(t.amount_minor)}</td>
      <td data-col="method"><MethodCell t={t} /></td>
      <td data-col="status">
        <StatusBadge tone={t.status}>{STATUS_LABEL[t.status] || t.status}</StatusBadge>
        {t.is_duplicate && <small className="duplicate-flag" title={t.duplicate_of ? `Similar to ${t.duplicate_of}` : "Similar payment attempt detected"}><Icon id="i-alert" />Possible duplicate</small>}
      </td>
      <td className="td-date" data-col="date">{dateTime(t.created_at)}</td>
      <td data-col="actions">
        <button className="icon-btn row-btn" data-row={t.public_id} data-status={t.status} aria-label={`Actions for ${t.public_id}`} aria-haspopup="menu" aria-expanded={expanded ? "true" : "false"} onClick={(e) => toggle(e.currentTarget)}>
          <Icon id="i-dots" />
        </button>
      </td>
    </tr>
  );
}

const HEAD = ["#", "Customer", "Amount", "Payment Method", "Status", "Date & Time"];

/** Transactions table (dashboard "Recent Transactions" and the Transactions page). */
export function TransactionsTable({ id, rows, emptyText }) {
  return (
    <table className="table" id={id}>
      <thead><tr>{HEAD.map((h) => <th key={h}>{h}</th>)}<th><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>
        {rows && (rows.length
          ? rows.map((t) => <TransactionRow key={t.public_id} t={t} />)
          : <tr><td className="table__empty" colSpan={7}>{emptyText}</td></tr>)}
      </tbody>
    </table>
  );
}
