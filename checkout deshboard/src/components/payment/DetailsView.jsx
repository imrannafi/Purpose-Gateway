import { useCheckout } from "../../context/CheckoutContext.jsx";
import { METHOD_ICON, METHOD_LABEL } from "../../lib/constants.js";
import View from "../common/View.jsx";
import TrustList from "../common/TrustList.jsx";
import CardPanel from "./card/CardPanel.jsx";
import MobilePanel from "./mobile/MobilePanel.jsx";
import WalletPanel from "./wallet/WalletPanel.jsx";
import GroupPanel from "./group/GroupPanel.jsx";

/** Step 2: the payment interface for the chosen (available) method. */
export default function DetailsView() {
  const { view, method, showSeq, backToMethods, cancelPayment, busy, group } = useCheckout();

  return (
    <View active={view.name === "details"} dir={view.dir} className="view" data-view="details" id="viewDetails">
      <div className="details-bar">
        <button type="button" className="back-btn" id="backToMethods" onClick={backToMethods} hidden={!!group}>
          <svg><use href="#i-arrow-left" /></svg><span>Change method</span>
        </button>
        <span className="details-bar__method" id="detailsMethod">
          {method && <><svg><use href={"#" + METHOD_ICON[method]} /></svg>{METHOD_LABEL[method]}</>}
        </span>
        <span className="ssl ssl--sm"><svg><use href="#i-shield" /></svg>SSL Encrypted</span>
      </div>

      <CardPanel active={method === "card"} showSeq={showSeq.card} />
      <MobilePanel active={method === "mobile"} showSeq={showSeq.mobile} />
      <WalletPanel active={method === "wallet"} showSeq={showSeq.wallet} />
      <GroupPanel active={method === "group"} showSeq={showSeq.group} />

      <TrustList small />
      <button type="button" className="link-btn link-btn--danger cancel-link" onClick={cancelPayment} disabled={busy}>
        <svg><use href="#i-x" /></svg>Cancel payment and return to merchant
      </button>
    </View>
  );
}
