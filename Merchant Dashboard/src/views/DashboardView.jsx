import { useNav } from "../hooks/index.js";
import { useActions } from "../context/ActionsContext.jsx";
import Icon from "../components/ui/Icon.jsx";
import KpiGrid from "./dashboard/KpiGrid.jsx";
import RevenueCard from "./dashboard/RevenueCard.jsx";
import BalanceCard from "./dashboard/BalanceCard.jsx";
import GatewaysCard from "./dashboard/GatewaysCard.jsx";
import RecentTransactions from "./dashboard/RecentTransactions.jsx";

function QuickActions() {
  const nav = useNav();
  const { openCreateLink } = useActions();
  return (
    <article className="card qa" aria-labelledby="qaTitle">
      <h2 className="card__title" id="qaTitle"><Icon id="i-bolt" className="card__title-icon card__title-icon--blue" />Quick Actions</h2>
      <div className="qa__grid">
        <button className="qa__btn" onClick={openCreateLink}><Icon id="i-link" />Create Payment Link</button>
        <button className="qa__btn" onClick={(e) => nav("analytics", e)}><Icon id="i-bars-solid" />View Analytics</button>
        <button className="qa__btn" onClick={(e) => nav("payouts", e)}><Icon id="i-wallet" />Manage Payouts</button>
        <button className="qa__btn" onClick={(e) => nav("settings", e)}><Icon id="i-gear-solid" />Settings</button>
      </div>
    </article>
  );
}

export default function DashboardView({ active, range }) {
  return (
    <section className={"view" + (active ? " is-active" : "")} data-view="dashboard" aria-label="Dashboard overview">
      <KpiGrid range={range} />

      <div className="grid-main">
        <RevenueCard />
        <div className="stack">
          <BalanceCard />
          <GatewaysCard />
        </div>
      </div>

      <div className="grid-bottom">
        <RecentTransactions />
        <QuickActions />
      </div>
    </section>
  );
}
