import { CheckoutProvider } from "./context/CheckoutContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import IconSprite from "./components/common/IconSprite.jsx";
import Background from "./components/layout/Background.jsx";
import Topbar from "./components/layout/Topbar.jsx";
import Footer from "./components/layout/Footer.jsx";
import OrderSummary from "./components/summary/OrderSummary.jsx";
import PaymentSection from "./components/payment/PaymentSection.jsx";
import SuccessModal from "./components/success/SuccessModal.jsx";

export default function App() {
  return (
    <ToastProvider>
      <CheckoutProvider>
        <IconSprite />
        <Background />

        <div className="page">
          <div className="shell">
            <Topbar />
            <main className="layout">
              <OrderSummary />
              <PaymentSection />
            </main>
          </div>
          <Footer />
        </div>

        <SuccessModal />
      </CheckoutProvider>
    </ToastProvider>
  );
}
