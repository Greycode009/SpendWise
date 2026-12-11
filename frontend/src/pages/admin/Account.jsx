import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { ConfirmSheet, Section, Segmented, Spinner } from '../../components/ui.jsx';
import { PasswordField, TextField } from '../../components/fields.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useSession } from '../../hooks/useSession.js';
import { useTheme } from '../../hooks/useTheme.js';
import { api, errorMessage } from '../../services/api.js';
import { logout } from '../../services/auth.js';
import { session as sessionStore } from '../../services/session.js';
import { AdminHeader } from './ui.jsx';

function NameForm({ user }) {
  const toast = useToast();
  const [name, setName] = useState(user?.name || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <form
      className="card space-y-4 p-5"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return setError('Enter your name');
        setBusy(true);
        try {
          const { data } = await api.patch('/auth/me', { name: name.trim() });
          sessionStore.update({ user: data.user });
          toast('Name updated');
        } catch (err) {
          setError(errorMessage(err, 'Could not save your name'));
        } finally {
          setBusy(false);
        }
      }}
    >
      <TextField label="Name" value={name} onChange={(v) => (setName(v), setError(null))} maxLength={60} autoComplete="name" error={error} required />
      <div>
        <p className="field-label">Email</p>
        <p className="text-[15px]">{user?.email}</p>
        <p className="mt-1 text-sm text-fg-3">Another admin can change it from the Users screen</p>
      </div>
      <button type="submit" className="btn btn-secondary" disabled={busy || name.trim() === user?.name}>
        {busy && <Spinner className="size-4" label="Saving" />}
        Save name
      </button>
    </form>
  );
}

function PasswordForm() {
  const toast = useToast();
  const [pw, setPw] = useState({ current: '', next: '', error: null, busy: false });
  return (
    <form
      className="card space-y-4 p-5"
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        if (pw.next.length < 8) return setPw((p) => ({ ...p, error: 'Use a new password of at least 8 characters' }));
        setPw((p) => ({ ...p, busy: true, error: null }));
        try {
          const { data } = await api.post('/auth/me/password', { currentPassword: pw.current, newPassword: pw.next });
          sessionStore.update({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user });
          setPw({ current: '', next: '', error: null, busy: false });
          toast('Password changed');
        } catch (err) {
          setPw((p) => ({ ...p, busy: false, error: errorMessage(err, 'Could not change your password') }));
        }
      }}
    >
      <PasswordField label="Current password" value={pw.current} onChange={(v) => setPw((p) => ({ ...p, current: v, error: null }))} autoComplete="current-password" required />
      <PasswordField label="New password" value={pw.next} onChange={(v) => setPw((p) => ({ ...p, next: v, error: null }))} autoComplete="new-password" required hint="At least 8 characters. Your other devices are signed out" />
      {pw.error && (
        <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
          {pw.error}
        </p>
      )}
      <button type="submit" className="btn btn-secondary" disabled={pw.busy || !pw.current || !pw.next}>
        {pw.busy && <Spinner className="size-4" label="Saving" />}
        Change password
      </button>
    </form>
  );
}

export default function AdminAccount() {
  const user = useSession()?.user;
  const [theme, setTheme] = useTheme();
  const [confirm, setConfirm] = useState(false);
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-2xl">
      <AdminHeader title="Your account" subtitle="Admin accounts run SpendWise and have no ledger of their own" />
      <div className="space-y-8">
        <Section title="Profile">
          <NameForm user={user} />
        </Section>
        <Section title="Password">
          <PasswordForm />
        </Section>
        <Section title="Theme">
          <Segmented
            label="Theme"
            value={theme}
            onChange={setTheme}
            options={[
              { value: 'system', label: <><Monitor className="size-4" strokeWidth={1.5} aria-hidden="true" />Auto</> },
              { value: 'light', label: <><Sun className="size-4" strokeWidth={1.5} aria-hidden="true" />Light</> },
              { value: 'dark', label: <><Moon className="size-4" strokeWidth={1.5} aria-hidden="true" />Dark</> },
            ]}
          />
        </Section>
        <Section>
          <p className="mb-3 text-sm text-fg-2">To track your own money, sign up with a different email. Admin accounts cannot hold entries</p>
          <button type="button" className="btn btn-danger-ghost w-full justify-start" onClick={() => setConfirm(true)}>
            <LogOut className="size-[18px]" strokeWidth={1.5} aria-hidden="true" /> Log out
          </button>
          <p className="num mt-4 text-center text-xs text-fg-3">SpendWise {__APP_VERSION__}</p>
        </Section>
      </div>
      <ConfirmSheet
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Log out?"
        message="You can sign in again at any time."
        confirmLabel="Log out"
        onConfirm={async () => {
          await logout();
          navigate('/login', { replace: true });
        }}
      />
    </div>
  );
}
