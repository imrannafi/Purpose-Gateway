/* Sign-in for the live dashboard (Supabase Auth). Renders the app only for a
   signed-in member of a merchant; mock mode (VITE_USE_MOCK=true) skips it. */
import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase.js";
import { memberContext, resetLiveContext } from "../../services/live.js";
import { USE_MOCK } from "../../services/api.js";

export default function AuthGate({ children }) {
  const [state, setState] = useState(USE_MOCK ? "ready" : "checking"); // checking | signed_out | no_merchant | ready
  const [email, setEmail] = useState("");

  useEffect(() => {
    if (USE_MOCK) return undefined;
    let alive = true;
    const check = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!alive) return;
      if (!session) { setState("signed_out"); return; }
      setEmail(session.user.email);
      try {
        await memberContext();
        if (alive) setState("ready");
      } catch (e) {
        if (alive) setState(e.code === "no_merchant" ? "no_merchant" : "signed_out");
      }
    };
    check();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") { resetLiveContext(); setState("signed_out"); }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  if (state === "ready") return children;
  if (state === "checking") return <AuthShell><p className="auth__muted">Loading your dashboard…</p></AuthShell>;
  if (state === "no_merchant") {
    return (
      <AuthShell>
        <h1 className="auth__title">No merchant linked</h1>
        <p className="auth__muted">You&apos;re signed in as <b>{email}</b>, but this account isn&apos;t a member of a merchant yet. Ask Purpose Gateway to link it.</p>
        <button type="button" className="btn btn--ghost btn--block" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </AuthShell>
    );
  }
  return <SignIn onSignedIn={() => { resetLiveContext(); window.location.reload(); }} />;
}

function SignIn({ onSignedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) { setError("Enter your email and password."); return; }
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setError(err.message === "Invalid login credentials" ? "Wrong email or password." : err.message);
      setBusy(false);
      return;
    }
    onSignedIn();
  };

  return (
    <AuthShell>
      <h1 className="auth__title">Sign in to your dashboard</h1>
      <p className="auth__muted">Payments, refunds and balances from Purpose Gateway.</p>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="authEmail">Email</label>
          <input id="authEmail" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="authPassword">Password</label>
          <input id="authPassword" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        {error && <p className="auth__error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </AuthShell>
  );
}

function AuthShell({ children }) {
  return (
    <div className="auth">
      <div className="auth__card">
        <div className="auth__brand"><span className="auth__logo">P</span><span>Purpose Gateway<small>Merchant dashboard</small></span></div>
        {children}
      </div>
    </div>
  );
}
