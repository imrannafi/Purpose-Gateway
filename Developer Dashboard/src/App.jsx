import { useEffect } from "react";
import IconSprite from "./components/common/IconSprite";
import Sidebar from "./components/layout/Sidebar";
import Topbar from "./components/layout/Topbar";
import Footer from "./components/layout/Footer";
import Hero from "./components/dashboard/Hero";
import ApiKeysCard from "./components/dashboard/ApiKeysCard";
import QuickLinksCard from "./components/dashboard/QuickLinksCard";
import UsageCard from "./components/dashboard/UsageCard";
import GettingStartedCard from "./components/dashboard/GettingStartedCard";
import LiveStatusCard from "./components/dashboard/LiveStatusCard";
import TutorialModal from "./components/modals/TutorialModal";
import ViewModal from "./components/modals/ViewModal";
import { ToastProvider } from "./context/ToastContext";
import { PortalProvider, usePortal } from "./context/PortalContext";

/** Closes the open popover (notifications / profile menu) on any click outside it. */
function usePopoverDismiss() {
  const { popover, closePopover } = usePortal();
  useEffect(() => {
    if (!popover) return undefined;
    const onClick = (e) => {
      const panel = document.querySelector('[data-popover="' + popover + '"]');
      if (!panel || !panel.contains(e.target)) closePopover();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [popover, closePopover]);
}

function Portal() {
  usePopoverDismiss();
  return (
    <>
      <IconSprite />
      <div className="app">
        <Sidebar />
        <div className="main">
          <Topbar />
          <main className="content" id="portal">
            <Hero />
            <section className="grid grid--top">
              <ApiKeysCard />
              <QuickLinksCard />
              <UsageCard />
            </section>
            <section className="grid grid--bottom">
              <GettingStartedCard />
              <LiveStatusCard />
            </section>
            <Footer />
          </main>
        </div>
      </div>
      <TutorialModal />
      <ViewModal />
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <PortalProvider>
        <Portal />
      </PortalProvider>
    </ToastProvider>
  );
}
