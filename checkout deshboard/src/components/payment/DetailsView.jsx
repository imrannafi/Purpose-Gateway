import { useCheckout } from "../../context/CheckoutContext.jsx";
import { METHOD_ICON, METHOD_LABEL } from "../../lib/constants.js";
import View from "../common/View.jsx";
import TrustList from "../common/TrustList.jsx";
import CardPanel from "./card/CardPanel.jsx";
import MobilePanel from "./mobile/MobilePanel.jsx";
import WalletPanel from "./wallet/WalletPanel.jsx";
import GroupPanel from "./group/GroupPanel.jsx";

/** Step 2: the payment interface for the chosen method. */
export default function DetailsView() {
  const { view, method, showSeq, resetKey, groupLocked, backToMethods } = useCheckout();

  return (
    <View active={view.name === "details"} dir={view.dir} className="view" data-view="details" id="viewDetails">
      <div className="details-bar">
        <button
          type="button"
          className="back-btn"
          id="backToMethods"
          disabled={groupLocked}
          title={groupLocked ? "Cancel the group requests to change method" : ""}
          onClick={backToMethods}
        >
          <svg><use href="#i-arrow-left" /></svg><span>Change method</span>
        </button>
        <span className="details-bar__method" id="detailsMethod">
          {method && <><svg><use href={"#" + METHOD_ICON[method]} /></svg>{METHOD_LABEL[method]}</>}
        </span>
        <span className="ssl ssl--sm"><svg><use href="#i-shield" /></svg>SSL Encrypted</span>
      </div>

      {/* Panels stay mounted (like the original markup) and are remounted on restart. */}
      <CardPanel key={"card" + resetKey} active={method === "card"} showSeq={showSeq.card} />
      <MobilePanel key={"mobile" + resetKey} active={method === "mobile"} showSeq={showSeq.mobile} />
      <WalletPanel key={"wallet" + resetKey} active={method === "wallet"} showSeq={showSeq.wallet} />
      <GroupPanel key={"group" + resetKey} active={method === "group"} showSeq={showSeq.group} />

      <TrustList small />
    </View>
  );
}
