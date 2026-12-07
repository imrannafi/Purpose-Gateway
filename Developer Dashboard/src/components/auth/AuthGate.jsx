/* Sign-in for the developer portal (Supabase Auth, the same accounts as the
   Merchant Dashboard). The portal renders only for a user who is an active
   member of a merchant; everyone else sees a sign-in form or an explanation. */
import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import { memberContext, resetContext } from "../../api/client";

export default function AuthGate({ children }) {
  const [state, setState] = useState("checking"); // checking | signed_out | no_merchant | error | ready
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    memberContext().then(
      () => { if (alive) setState("ready"); },
      async (error) => {
        if (!alive) return;
        const { data: { session } } = await supabase.auth.getSession();
        setEmail(session?.user?.email || "");
        if (error.code === "no_merchant") setState("no_merchant");
        else if (error.code === "signed_out" || !session) setState("signed_out");
        else { setMessage(error.message); setState("error"); }
      }
    );
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") { resetContext(); setState("signed_out"); }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  if (state === "ready") return children;
  if (state === "checking") return <Shell><p className="dev-auth__muted">Checking your session…</p></Shell>;
  if (state === "error") {
    return (
      <Shell>
        <h1 className="dev-auth__title">Unable to reach Purpose Gateway</h1>
        <p className="dev-auth__muted">{message || "Check your connection and try again."}</p>
        <button type="button" className="btn btn--blue dev-auth__block" onClick={() => window.location.reload()}>Retry</button>
      </Shell>
    );
  }
  if (state === "no_merchant") {
    return (
      <Shell>
        <h1 className="dev-auth__title">No merchant account yet</h1>
        <p className="dev-auth__muted">You&apos;re signed in as <b>{email}</b>, but this account isn&apos;t an active member of any merchant.</p>
        <p className="dev-auth__muted">Create your business in the Merchant Dashboard, or ask the owner of your merchant account to invite you as a <b>developer</b>.</p>
        <button type="button" className="btn btn--ghost dev-auth__block" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </Shell>
    );
  }
  return <SignIn />;
}

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    setBusy(true);
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (authError) {
      setError(authError.message === "Invalid login credentials" ? "Wrong email or password." : authError.message);
      setBusy(false);
      return;
    }
    resetContext();
    window.location.reload();
  };

  return (
    <Shell>
      <h1 className="dev-auth__title">Sign in to the developer portal</h1>
      <p className="dev-auth__muted">Use the same account as your Purpose Gateway Merchant Dashboard.</p>
      <form onSubmit={submit} noValidate className="dev-auth__form">
        <label className="v-field">Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="v-field">Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="dev-auth__error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--blue dev-auth__block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </Shell>
  );
}

function Shell({ children }) {
  return (
    <div className="dev-auth">
      <div className="dev-auth__card">
        <div className="dev-auth__brand">Purpose Gateway<small>Developer portal</small></div>
        {children}
      </div>
    </div>
  );
}
