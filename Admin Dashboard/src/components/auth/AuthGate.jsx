/* Sign-in for the admin dashboard (Supabase Auth). Renders the app only for an
   account with an active row in public.admin_users; everyone else sees a sign-in
   form or an explanation of how platform admin access is granted. */
import { useEffect, useState } from 'react';
import BrandLogo from '../layout/BrandLogo.jsx';
import { supabase } from '../../services/supabase.js';
import DataService, { adminContext, resetAdminContext } from '../../services/dataService.js';

export default function AuthGate({ children }) {
  const [state, setState] = useState('checking'); // checking | signed_out | not_admin | error | ready
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const ctx = await adminContext();
        if (!alive) return;
        setEmail(ctx.email);
        setState('ready');
      } catch (error) {
        if (!alive) return;
        const { data: { session } } = await supabase.auth.getSession();
        setEmail(session?.user?.email || '');
        if (error.code === 'not_admin') setState('not_admin');
        else if (error.code === 'signed_out' || !session) setState('signed_out');
        else { setMessage(error.message); setState('error'); }
      }
    };
    check();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') { resetAdminContext(); setState('signed_out'); }
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  if (state === 'ready') return children;
  if (state === 'checking') return <AuthShell><p className="admin-auth__muted">Checking your administrator session…</p></AuthShell>;
  if (state === 'error') {
    return (
      <AuthShell>
        <h1 className="admin-auth__title">Unable to reach the database</h1>
        <p className="admin-auth__muted">{message || 'Check your connection and try again.'}</p>
        <button type="button" className="merchant-btn merchant-btn--primary admin-auth__block" onClick={() => window.location.reload()}>Retry</button>
      </AuthShell>
    );
  }
  if (state === 'not_admin') {
    return (
      <AuthShell>
        <h1 className="admin-auth__title">Administrator access required</h1>
        <p className="admin-auth__muted">You&apos;re signed in as <b>{email}</b>, but this account is not an active Purpose Gateway platform administrator.</p>
        <p className="admin-auth__muted">An existing Super Admin can add you from <b>Admin User &amp; Role Management</b>. For the very first admin, run this once in the Supabase SQL editor:</p>
        <pre className="admin-auth__code">{`insert into public.admin_users (profile_id, role_id, status)
select p.id, r.id, 'active'
from public.profiles p, public.roles r
where p.email = '${email || 'you@example.com'}'
  and r.name = 'super_admin';`}</pre>
        <button type="button" className="merchant-btn admin-auth__block" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </AuthShell>
    );
  }
  return <SignIn onSignedIn={() => { resetAdminContext(); window.location.reload(); }} />;
}

function SignIn({ onSignedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) { setError('Enter your email and password.'); return; }
    setBusy(true);
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (authError) {
      setError(authError.message === 'Invalid login credentials' ? 'Wrong email or password.' : authError.message);
      setBusy(false);
      return;
    }
    try {
      resetAdminContext();
      await adminContext();
      await DataService.recordAdminAuthEvent('login');
    } catch { /* the gate shows the "not an admin" screen after reload */ }
    onSignedIn();
  };

  return (
    <AuthShell>
      <h1 className="admin-auth__title">Sign in to the admin console</h1>
      <p className="admin-auth__muted">Platform operations for Purpose Gateway. Access is limited to approved administrators.</p>
      <form onSubmit={submit} noValidate className="admin-auth__form">
        <label>Email<input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {error && <p className="admin-auth__error" role="alert">{error}</p>}
        <button type="submit" className="merchant-btn merchant-btn--primary admin-auth__block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </AuthShell>
  );
}

function AuthShell({ children }) {
  return (
    <div className="admin-auth">
      <div className="admin-auth__card">
        <div className="admin-auth__brand"><BrandLogo /><span>Purpose Gateway<small>Admin console</small></span></div>
        {children}
      </div>
    </div>
  );
}
