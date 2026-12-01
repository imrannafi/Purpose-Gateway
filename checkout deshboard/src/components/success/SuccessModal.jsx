/* Payment success popup: animated check, confetti and receipt. */
import { useEffect, useRef, useState } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";
import { METHOD_LABEL } from "../../lib/constants.js";
import { confetti } from "../../lib/confetti.js";
import { money } from "../../lib/format.js";
import { useModal } from "../../hooks/useModal.js";
import { useReplay } from "../../hooks/useReplay.js";
import Modal from "../common/Modal.jsx";

const COPY = {
  card: { msg: "Your card payment was approved.", thanks: "Thank you for your purchase! A confirmation has been sent to your email." },
  mobile: { msg: "Your mobile banking payment was verified by the provider.", thanks: "Thank you for your purchase! A confirmation has been sent to your email." },
  wallet: { msg: "The amount was paid from your Purpose Wallet.", thanks: "Thank you for your purchase! Your new wallet balance is updated." },
  group: { msg: "Everyone has paid their share and your order is fully paid.", thanks: "Thank you — and thanks to everyone who chipped in! Each contributor gets their own receipt." },
};

export default function SuccessModal() {
  const { success, order, restart, setCelebrate, toast } = useCheckout();
  const modal = useModal();
  const doneRef = useRef(null);
  const canvasRef = useRef(null);
  const [shown, setShown] = useState(null); // the payment currently displayed
  const [playSeq, setPlaySeq] = useState(0);

  const playCls = useReplay(modal.ref, "is-play", playSeq);

  useEffect(() => {
    if (!success) return;
    setShown(success);
    modal.open({ initialFocus: doneRef, onClose: () => restart() });
    setPlaySeq((n) => n + 1);
    const t1 = setTimeout(() => confetti(canvasRef.current), 350);
    setCelebrate(true);
    const t2 = setTimeout(() => setCelebrate(false), 1600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [success?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const payment = shown?.payment;
  const copy = COPY[shown?.method] || COPY.card;
  const rows = payment ? [
    ["Transaction ID", payment.gateway_reference],
    ["Payment method", METHOD_LABEL[shown.method] || shown.method],
    ...(shown.detail ? [["Paid with", shown.detail]] : []),
    ...(payment.provider_transaction_id ? [["Provider reference", payment.provider_transaction_id]] : []),
    ["Order number", order?.order_number],
    ["Date", new Date(payment.paid_at || Date.now()).toLocaleString()],
  ] : [];

  const copyRef = async () => {
    const ref = payment?.gateway_reference;
    if (!ref) return;
    try { await navigator.clipboard.writeText(ref); toast("Transaction ID copied"); } catch { toast(ref); }
  };

  return (
    <Modal controller={modal} id="successModal" className={playCls} labelledBy="successTitle">
      <canvas className="confetti" id="confetti" aria-hidden="true" ref={canvasRef}></canvas>
      <div className="modal__card success-card">
        <div className="success-check" aria-hidden="true">
          <span className="success-check__burst"></span>
          <svg viewBox="0 0 100 100">
            <circle className="success-check__circle" cx="50" cy="50" r="44" />
            <path className="success-check__tick" d="M30 52l13 13 27-29" />
          </svg>
        </div>
        <h2 id="successTitle" tabIndex={-1}>Payment Successful!</h2>
        <p className="success-card__msg" id="successMsg">{payment ? copy.msg : "Your payment has been processed successfully."}</p>
        <div className="success-card__amount"><small>Amount paid</small><strong id="successAmount">{money(payment?.amount_minor)}</strong></div>
        <dl className="receipt" id="receipt">
          {rows.map(([k, v], i) => (
            <div key={k} style={{ "--i": i }}><dt>{k}</dt><dd className={k === "Transaction ID" ? "is-ref" : undefined}>{v}</dd></div>
          ))}
        </dl>
        <p className="success-card__thanks" id="successThanks">{payment ? copy.thanks : "Thank you for shopping with Purpose Gateway."}</p>
        <div className="success__actions">
          <button type="button" className="btn-ghost" id="copyRef" onClick={copyRef}><svg><use href="#i-copy" /></svg>Copy transaction ID</button>
          <button type="button" className="btn-primary" id="successDone" ref={doneRef} onClick={() => modal.close("done")}>Done</button>
        </div>
      </div>
    </Modal>
  );
}
