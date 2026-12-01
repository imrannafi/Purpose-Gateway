import { useEffect, useRef, useState } from "react";
import api from "../../services/api.js";
import { useNav } from "../../hooks/index.js";
import { useAppData } from "../../context/AppDataContext.jsx";
import Icon from "../../components/ui/Icon.jsx";
import { TransactionsTable } from "../../components/TransactionRow.jsx";

export default function RecentTransactions() {
  const { ready, versions, reportInitError } = useAppData();
  const nav = useNav();
  const [rows, setRows] = useState(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (!ready) return;
    const first = !loaded.current;
    api.listTransactions({ page: 1, page_size: 4 }).then(({ data }) => { loaded.current = true; setRows(data); })
      .catch((err) => (first ? reportInitError(err) : console.error(err)));
  }, [ready, versions.recent, reportInitError]);

  return (
    <article className="card tx" aria-labelledby="txTitle">
      <div className="card__head">
        <h2 className="card__title" id="txTitle"><Icon id="i-swap" className="card__title-icon card__title-icon--blue" />Recent Transactions</h2>
        <a className="view-all" href="#transactions" onClick={(e) => nav("transactions", e)}>View All <Icon id="i-arrow-right" /></a>
      </div>
      <div className="table-wrap">
        <TransactionsTable id="recentTable" rows={rows} emptyText="No transactions yet." />
      </div>
    </article>
  );
}
