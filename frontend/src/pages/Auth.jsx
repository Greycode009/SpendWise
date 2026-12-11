import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CloudOff, ShieldCheck, Smartphone, Users } from 'lucide-react';
import { CURRENCIES } from '@spendwise/shared';
import Logo from '../components/Logo.jsx';
import { PasswordField, TextField } from '../components/fields.jsx';
import { Spinner } from '../components/ui.jsx';
import { useOnline } from '../hooks/useOnline.js';
import { useSession } from '../hooks/useSession.js';
import { errorMessage } from '../services/api.js';
import { login, register } from '../services/auth.js';
import { appStatus } from '../services/admin.js';

/** A slice of the real ledger, with plausible figures, so the sign-in screen shows what the app is. */
function LedgerPreview() {
  const rows = [
    { label: 'Groceries', meta: 'Today · Cash', amount: '−Rs 1,840', tone: 'text-fg' },
    { label: 'Salary', meta: 'Yesterday · Bank', amount: '+Rs 65,000', tone: 'text-income' },
    { label: 'Sita Gurung', meta: 'Lent · due in 3 days', amount: 'Rs 5,000', tone: 'text-lent' },
    { label: 'Bijay Thapa', meta: 'Borrowed · 2 Nov', amount: 'Rs 2,500', tone: 'text-fg-3', settled: true },
  ];
  return (
    <div className="card w-full max-w-sm p-6 text-fg shadow-[0_12px_32px_rgb(0_0_0/0.25)]" aria-hidden="true">
      <p className="text-sm text-fg-2">Balance</p>
      <p className="num mt-2 text-4xl font-medium">Rs 48,250</p>
      <div className="mt-6 divide-y divide-line border-t border-dashed border-line-strong">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-medium">{r.label}</p>
              <p className="truncate text-sm text-fg-3">{r.meta}</p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className={`num text-[15px] ${r.tone}`}>{r.amount}</span>
              {r.settled && <span className="stamp text-income">Settled</span>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function AuthShell({ title, subtitle, children, footer }) {
  const online = useOnline();
  useEffect(() => {
    document.title = `${title} · SpendWise`;
  }, [title]);
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(480px,1fr)]">
      <div className="bahi-cloth hidden flex-col py-12 pr-12 pl-16 lg:flex">
        <Logo markClass="ring-1 ring-white/25" />
        <div className="my-auto grid gap-12 pt-10">
          <div className="max-w-md">
            <h2 className="font-display text-[40px] leading-[1.1] font-medium tracking-[-0.02em]">A pocket ledger for what you spend, earn, lend and borrow</h2>
            <ul className="mt-6 space-y-3 opacity-90">
              <li className="flex gap-3">
                <CloudOff className="mt-0.5 size-[18px] shrink-0 text-string" strokeWidth={1.5} aria-hidden="true" /> Works without internet, syncs when you are back online
              </li>
              <li className="flex gap-3">
                <Users className="mt-0.5 size-[18px] shrink-0 text-string" strokeWidth={1.5} aria-hidden="true" /> Tracks who owes you and whom you owe
              </li>
              <li className="flex gap-3">
                <Smartphone className="mt-0.5 size-[18px] shrink-0 text-string" strokeWidth={1.5} aria-hidden="true" /> Installs on your phone like an app
              </li>
              <li className="flex gap-3">
                <ShieldCheck className="mt-0.5 size-[18px] shrink-0 text-string" strokeWidth={1.5} aria-hidden="true" /> Records stay private to your account
              </li>
            </ul>
          </div>
          <LedgerPreview />
        </div>
      </div>
      <main className="flex flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Logo className="mb-12 lg:hidden" />
          <h1 className="font-display text-[30px] leading-tight font-medium tracking-[-0.01em]">{title}</h1>
          <p className="mt-2 text-fg-2">{subtitle}</p>
          {!online && (
            <p className="mt-4 flex items-center gap-2 rounded-lg bg-warn-soft p-3 text-sm text-warn" role="status">
              <CloudOff className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" /> You are offline. Signing in needs a connection the first time
            </p>
          )}
          <div className="mt-8">{children}</div>
          <p className="mt-8 text-center text-sm text-fg-2">{footer}</p>
        </div>
      </main>
    </div>
  );
}

export function Login() {
  const [params] = useSearchParams();
  const current = useSession();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(current?.user?.email || '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const reauth = params.get('reauth') && current?.expired;

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(email.trim(), password);
      const from = location.state?.from;
      const target = from?.pathname && !/^\/(login|register)/.test(from.pathname) ? `${from.pathname}${from.search || ''}` : '/';
      navigate(target, { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Could not sign in'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title={reauth ? 'Sign in again' : 'Welcome back'}
      subtitle={reauth ? 'Your session expired. Changes on this device are safe and sync after you sign in' : 'Sign in to your SpendWise account'}
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-medium text-accent-ink underline-offset-4 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form className="space-y-4" onSubmit={submit} noValidate>
        <TextField label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" required />
        <PasswordField value={password} onChange={setPassword} autoComplete="current-password" required />
        {error && <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={loading || !email || !password}>
          {loading && <Spinner className="size-4" label="Signing in" />} Sign in
        </button>
      </form>
    </AuthShell>
  );
}

export function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', currency: 'NPR' });
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [closed, setClosed] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    appStatus()
      .then((s) => setClosed(!s.registrationOpen))
      .catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    setError(null);
    if (form.password.length < 8) return setError('Use a password of at least 8 characters');
    setLoading(true);
    try {
      await register({ ...form, email: form.email.trim(), name: form.name.trim() });
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Could not create your account'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Your entries stay on this device and sync to your account"
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent-ink underline-offset-4 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {closed && (
        <p className="mb-4 rounded-lg bg-warn-soft p-3 text-sm text-warn" role="status">
          New sign-ups are closed at the moment. If you need an account, ask the SpendWise team
        </p>
      )}
      <form className="space-y-4" onSubmit={submit} noValidate>
        <TextField label="Your name" value={form.name} onChange={set('name')} autoComplete="name" required />
        <TextField label="Email" type="email" value={form.email} onChange={set('email')} autoComplete="email" required />
        <PasswordField value={form.password} onChange={set('password')} autoComplete="new-password" required hint="At least 8 characters" />
        <div>
          <label className="field-label" htmlFor="currency">
            Currency
          </label>
          <select id="currency" className="input" value={form.currency} onChange={(e) => set('currency')(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.label}
              </option>
            ))}
          </select>
        </div>
        {error && <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">{error}</p>}
        <button type="submit" className="btn btn-primary w-full" disabled={closed || loading || !form.name || !form.email || !form.password}>
          {loading && <Spinner className="size-4" label="Creating account" />} Create account
        </button>
      </form>
    </AuthShell>
  );
}
