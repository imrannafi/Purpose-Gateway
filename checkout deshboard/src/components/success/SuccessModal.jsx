/* Payment success popup: shown only when the server reports the payment as
   succeeded (after provider verification). Done returns to the merchant. */
import { useEffect, useRef, useState } from "react";
import { useCheckout } from "../../context/CheckoutContext.jsx";
import { confetti } from "../../lib/confetti.js";
import { money } from "../../lib/format.js";
import { useModal } from "../../hooks/useModal.js";
import { useReplay } from "../../hooks/useReplay.js";
import Modal from "../common/Modal.jsx";

export default function SuccessModal() {
  const { success, payment, merchant, session, setCelebrate, toast, returnToMerchant } = useCheckout();
  const modal = useModal();
  const doneRef = useRef(null);
  const canvasRef = useRef(null);
  const [playSeq, setPlaySeq] = useState(0);
  const playCls = useReplay(modal.ref, "is-play", playSeq);
  const redirect = session?.redirect_url;

  useEffect(() => {
    if (!success) return;
    modal.open({ initialFocus: doneRef, onClose: () => returnToMerchant(redirect) });
    setPlaySeq((n) => n + 1);
    const t1 = setTimeout(() => confetti(canvasRef.current), 350);
    setCelebrate(true);
    const t2 = setTimeout(() => setCelebrate(false), 1600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [success?.seq]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = payment ? [
    ["Payment ID", payment.payment_id],
    ["Merchant", merchant?.name],
    ...(payment.order_id ? [["Order ID", payment.order_id]] : []),
    ["Date", new Date(payment.paid_at || Date.now()).toLocaleString()],
  ] : [];

  const copyRef = async () => {
    if (!payment?.payment_id) return;
    try { await navigator.clipboard.writeText(payment.payment_id); toast("Payment ID copied"); } catch { toast(payment.payment_id); }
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
        <p className="success-card__msg" id="successMsg">Your payment was confirmed by the payment provider.</p>
        <div className="success-card__amount"><small>Amount paid</small><strong id="successAmount">{money(payment?.amount_minor)}</strong></div>
        <dl className="receipt" id="receipt">
          {rows.map(([k, v], i) => (
            <div key={k} style={{ "--i": i }}><dt>{k}</dt><dd className={k === "Payment ID" ? "is-ref" : undefined}>{v}</dd></div>
          ))}
        </dl>
        <p className="success-card__thanks" id="successThanks">
          {redirect ? `You'll return to ${merchant?.name ?? "the merchant"} when you click Done.` : "Thank you for your payment."}
        </p>
        <div className="success__actions">
          <button type="button" className="btn-ghost" id="copyRef" onClick={copyRef}><svg><use href="#i-copy" /></svg>Copy payment ID</button>
          <button type="button" className="btn-primary" id="successDone" ref={doneRef} onClick={() => modal.close("done")}>Done</button>
        </div>
      </div>
    </Modal>
  );
}
