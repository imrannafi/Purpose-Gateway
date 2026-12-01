import { useCheckout } from "../../context/CheckoutContext.jsx";
import Stepper from "./Stepper.jsx";
import MethodsView from "./MethodsView.jsx";
import DetailsView from "./DetailsView.jsx";

export default function PaymentSection() {
  const { api, payRef } = useCheckout();

  return (
    <section className="card pay" aria-labelledby="payTitle" ref={payRef}>
      <Stepper />

      <div className="sandbox-bar" id="sandboxBar" hidden={!api.isSandbox}>
        <svg><use href="#i-alert" /></svg>
        <span><b>Sandbox mode</b> — no real money moves. Provider screens and contributor responses are simulated.</span>
      </div>

      <div className="stage" id="stage">
        <MethodsView />
        <DetailsView />
      </div>
    </section>
  );
}
