import { useState } from "react";

export default function Account({ navigate, t }) {
  const [mode, setMode] = useState("signup");
  const [codeRequested, setCodeRequested] = useState(false);
  const [message, setMessage] = useState("");

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setCodeRequested(false);
    setMessage("");
  };

  const createAccount = (event) => {
    event.preventDefault();
    setMessage(t("This is a demo. Your details were not saved and no account was created."));
  };

  const requestCode = (event) => {
    event.preventDefault();
    setCodeRequested(true);
    setMessage("");
  };

  const verifyCode = (event) => {
    event.preventDefault();
    setMessage(t("Demo sign-in complete. No account session was created."));
  };

  return (
    <section className="account-page" aria-labelledby="account-title">
      <a className="account-page__back" href="/" onClick={(event) => { event.preventDefault(); navigate("/"); }}>
        ← {t("Back to the shop")}
      </a>
      <div className="account-card">
        <span className="eyebrow">Nokshi Bazaar</span>
        <h1 id="account-title">{t(mode === "signup" ? "Welcome to the bazaar" : "Welcome back")}</h1>
        <p className="account-card__intro">
          {t(mode === "signup" ? "Create an account to keep your shopping details together." : "Sign in with your email or mobile number.")}
        </p>

        <div className="account-tabs" role="tablist" aria-label={t("Account options")}>
          <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "account-tabs__tab account-tabs__tab--active" : "account-tabs__tab"} onClick={() => changeMode("signup")}>
            {t("Create account")}
          </button>
          <button type="button" role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "account-tabs__tab account-tabs__tab--active" : "account-tabs__tab"} onClick={() => changeMode("signin")}>
            {t("Sign in")}
          </button>
        </div>

        <p className="account-demo-note">
          {t("Demo only — account details are not saved and no verification code is sent.")}
        </p>

        {mode === "signup" ? (
          <form className="account-form" onSubmit={createAccount}>
            <label>
              {t("Full name")}
              <input name="name" autoComplete="name" placeholder={t("Your name")} required />
            </label>
            <label>
              {t("Mobile number")}
              <input name="phone" type="tel" autoComplete="tel" placeholder="+880 1XXX-XXXXXX" required />
            </label>
            <label>
              {t("Email address")}
              <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required />
            </label>
            <button type="submit" className="account-form__submit">{t("Create account")}</button>
          </form>
        ) : (
          <form className="account-form" onSubmit={codeRequested ? verifyCode : requestCode}>
            <label>
              {t("Email or mobile number")}
              <input name="identifier" type="text" autoComplete="username" placeholder="you@example.com or +880 1XXX-XXXXXX" required />
            </label>
            {codeRequested && (
              <label>
                {t("6-digit demo code")}
                <input name="code" type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength="6" autoComplete="one-time-code" placeholder={t("Enter any 6 digits")} required />
              </label>
            )}
            <button type="submit" className="account-form__submit">
              {t(codeRequested ? "Continue with demo code" : "Continue")}
            </button>
          </form>
        )}

        {message && <p className="account-form__message" role="status">{message}</p>}
        <p className="account-card__footer">{t("Shopping as a guest is always available.")}</p>
      </div>
    </section>
  );
}
