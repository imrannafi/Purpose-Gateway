import { useCheckout } from "../../context/CheckoutContext.jsx";
import Stepper from "./Stepper.jsx";
import MethodsView from "./MethodsView.jsx";
import DetailsView from "./DetailsView.jsx";
import StatusView from "./StatusView.jsx";

export default function PaymentSection() {
  const { payRef, phase, payment, isOpen } = useCheckout();
  const payable = phase === "ready" && isOpen;

  return (
    <section className="card pay" aria-labelledby="payTitle" ref={payRef}>
      <Stepper />

      <div className="sandbox-bar" id="sandboxBar" hidden={payment?.environment !== "test"}>
        <svg><use href="#i-alert" /></svg>
        <span><b>Test mode</b> — this payment was created with a test API key. No real money moves.</span>
      </div>

      <div className="stage" id="stage">
        {payable ? (
          <>
            <MethodsView />
            <DetailsView />
          </>
        ) : (
          <StatusView />
        )}
      </div>
    </section>
  );
}
