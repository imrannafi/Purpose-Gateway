import { useState } from "react";

const faqs = [
  {
    question: "Can I shop without creating an account?",
    answer: "Yes. You can browse, add items to your bag, and check out as a guest.",
  },
  {
    question: "Are payments on this site real?",
    answer: "No. This is a university project demo. Payments run in test mode and no real money moves.",
  },
  {
    question: "What happens if I cancel a payment?",
    answer: "Your bag is saved so you can try again. The demo checkout does not take money for a cancelled payment.",
  },
  {
    question: "Can I send a support request here?",
    answer: "This demo does not have a live support service. The form on this page is for demonstration only and does not send or save messages.",
  },
];

export default function HelpSupport({ t }) {
  const [submitted, setSubmitted] = useState(false);

  const submitRequest = (event) => {
    event.preventDefault();
    event.currentTarget.reset();
    setSubmitted(true);
  };

  return (
    <section className="support-page" aria-labelledby="support-title">
      <header className="support-page__heading">
        <span className="eyebrow">{t("We’re here to help")}</span>
        <h1 id="support-title">{t("Help & Support")}</h1>
        <p>{t("Find answers about shopping, accounts, and payments in our demo store.")}</p>
      </header>

      <div className="support-layout">
        <section className="support-faq" aria-labelledby="faq-title">
          <h2 id="faq-title">{t("Frequently asked questions")}</h2>
          <div className="support-faq__list">
            {faqs.map((faq) => (
              <details className="support-faq__item" key={faq.question}>
                <summary>{t(faq.question)}</summary>
                <p>{t(faq.answer)}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="support-contact" aria-labelledby="contact-title">
          <h2 id="contact-title">{t("Contact support")}</h2>
          <p className="support-contact__intro">{t("You can try the form, but messages are not delivered in this demo.")}</p>
          <form className="support-form" onSubmit={submitRequest}>
            <label>
              {t("Your name")}
              <input name="name" autoComplete="name" placeholder={t("Your name")} required />
            </label>
            <label>
              {t("Email address")}
              <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
            </label>
            <label>
              {t("How can we help?")}
              <textarea name="message" rows="4" placeholder={t("Write your message")} required />
            </label>
            <button type="submit" className="support-form__submit">{t("Send message")}</button>
          </form>
          {submitted && (
            <p className="support-form__notice" role="status">
              {t("Demo only: your message was not sent or saved.")}
            </p>
          )}
        </section>
      </div>
    </section>
  );
}
