import { useRef } from "react";
import { money } from "../../../lib/format.js";
import Modal from "../../common/Modal.jsx";
import LogoTile from "../../common/LogoTile.jsx";

/** Sandbox provider authorization page (mock mode only). */
export default function ProviderModal({ controller, provider, maskedAccount, amountMinor, onAnswer, approveRef }) {
  return (
    <Modal controller={controller} id="providerModal" labelledBy="providerTitle">
      <div className="modal__card provider-card">
        <span className="provider-card__ribbon">SANDBOX</span>
        <div className="provider-card__logo" id="providerLogo">
          {provider && <LogoTile provider={provider} className="provider-card__tile" />}
        </div>
        <h3 id="providerTitle">{provider ? `${provider.name} secure checkout` : "Provider secure checkout"}</h3>
        <p className="provider-card__sub">Simulated provider authorization page</p>
        <dl className="provider-card__rows" id="providerRows">
          {provider && (
            <>
              <div><dt>Merchant</dt><dd>Purpose Gateway</dd></div>
              <div><dt>Account</dt><dd>{maskedAccount}</dd></div>
              <div><dt>Amount</dt><dd>{money(amountMinor)}</dd></div>
            </>
          )}
        </dl>
        <p className="provider-card__note">
          <svg><use href="#i-shield-o" /></svg>
          <span>In live mode this is <b data-provider-name>{provider ? provider.name : "the provider"}</b>&apos;s own page, where you enter the OTP sent to your phone and your PIN. Purpose Gateway never sees or stores them.</span>
        </p>
        <div className="provider-card__actions">
          <button type="button" className="btn-ghost" id="providerDecline" onClick={() => onAnswer(false)}>Decline</button>
          <button type="button" className="btn-primary" id="providerApprove" ref={approveRef} onClick={() => onAnswer(true)}><svg><use href="#i-check" /></svg>Approve payment</button>
        </div>
      </div>
    </Modal>
  );
}
