import { useEffect, useRef, useState } from "react";
import api from "../../services/api.js";
import { money, sanitizeDecimal } from "../../lib/format.js";
import { useAppData } from "../../context/AppDataContext.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import Icon from "../ui/Icon.jsx";

export default function CreateLinkModal() {
  const { invalidate } = useAppData();
  const { copyText } = useToast();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [openAmount, setOpenAmount] = useState(false);
  const [description, setDescription] = useState("");
  const [titleErr, setTitleErr] = useState("");
  const [amountErr, setAmountErr] = useState("");
  const [validated, setValidated] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [link, setLink] = useState(null);
  const titleRef = useRef(null);
  const amountRef = useRef(null);
  const copyRef = useRef(null);

  useEffect(() => { if (link) copyRef.current.focus(); }, [link]);

  const onOpenChange = (checked) => {
    setOpenAmount(checked);
    if (checked) { setAmount(""); setAmountErr(""); }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const trimmed = title.trim();
    const minor = openAmount ? null : Math.round(parseFloat(amount || "0") * 100);
    const tErr = trimmed ? "" : "Give the link a title.";
    const aErr = openAmount ? "" : !minor ? "Enter an amount, or let the customer choose." : minor < 1000 ? "Minimum amount is ৳10." : "";
    setTitleErr(tErr); setAmountErr(aErr); setValidated(true);
    if (tErr) return titleRef.current.focus();
    if (aErr) return amountRef.current.focus();
    setSubmitting(true);
    try {
      const created = await api.createPaymentLink({ title: trimmed, amount_minor: minor, description: description.trim() });
      invalidate("links");
      setLink(created);
    } catch (err) {
      console.error(err);
      setAmountErr(err.message || "Couldn't create your payment link.");
      setSubmitting(false);
    }
  };

  if (link) {
    return (
      <>
        <div className="success-box">
          <div className="success-box__icon"><Icon id="i-link" /></div>
          <h3 style={{ fontSize: 18 }}>Your link is ready</h3>
          <p className="muted" style={{ marginTop: 6 }}>{link.title} · {link.amount_minor ? money(link.amount_minor, true) : "Customer sets amount"}</p>
        </div>
        <div className="copy-row"><input readOnly value={link.url} aria-label="Payment link URL" /><button className="btn btn--primary btn--sm" ref={copyRef} onClick={() => copyText(link.url, "Payment link copied")}><Icon id="i-copy" />Copy</button></div>
        <button className="btn btn--ghost btn--block" data-close>Done</button>
      </>
    );
  }

  return (
    <form id="plForm" noValidate onSubmit={onSubmit}>
      <div className="field">
        <label htmlFor="plTitle">Title</label>
        <input id="plTitle" ref={titleRef} maxLength={80} placeholder="e.g. Eid Collection Order" autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value)} aria-invalid={validated ? (titleErr ? "true" : "false") : undefined} />
        <span className="field__error" id="plTitleErr" role="alert">{titleErr}</span>
      </div>
      <div className="field">
        <label htmlFor="plAmount">Amount</label>
        <div className="amount-input"><span>৳</span><input id="plAmount" ref={amountRef} inputMode="decimal" placeholder="0.00" autoComplete="off" disabled={openAmount} value={amount} onChange={(e) => setAmount(sanitizeDecimal(e.target.value))} aria-invalid={validated ? (amountErr ? "true" : "false") : undefined} /></div>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 500, fontSize: 13, marginTop: 4 }}><input type="checkbox" id="plOpen" style={{ width: 16, height: 16 }} checked={openAmount} onChange={(e) => onOpenChange(e.target.checked)} /> Let the customer enter the amount</label>
        <span className="field__error" id="plAmtErr" role="alert">{amountErr}</span>
      </div>
      <div className="field">
        <label htmlFor="plDesc">Description <span className="muted" style={{ fontWeight: 400 }}>(optional)</span></label>
        <textarea id="plDesc" maxLength={300} placeholder="What is the customer paying for?" value={description} onChange={(e) => setDescription(e.target.value)}></textarea>
      </div>
      <div className="form-actions">
        <button type="button" className="btn btn--ghost" data-close>Cancel</button>
        <button className="btn btn--primary" type="submit" disabled={submitting}>{submitting ? "Creating…" : "Create link"}</button>
      </div>
    </form>
  );
}
