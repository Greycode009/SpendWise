import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AtSign, ChevronRight, Coins, Download, KeyRound, LogOut, Monitor, Moon, RefreshCw, Smartphone, Sun, Tags, UserRound } from 'lucide-react';
import { CURRENCIES, formatBS, todayISO } from '@spendwise/shared';
import CurrencySheet from '../components/CurrencySheet.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { ConfirmSheet, Section, Segmented, Sheet } from '../components/ui.jsx';
import { useSyncSummary } from '../components/SyncBadge.jsx';
import { useToast } from '../components/Toast.jsx';
import { PasswordField, TextField } from '../components/fields.jsx';
import { api, errorMessage } from '../services/api.js';
import { useData } from '../hooks/useData.jsx';
import { useInstallPrompt } from '../hooks/useInstallPrompt.js';
import { useSession } from '../hooks/useSession.js';
import { useBrand, useTheme } from '../hooks/useTheme.js';
import { BRANDS } from '../brand/palettes.js';
import { BrandMark } from '../components/Logo.jsx';
import { useDateStyle } from '../hooks/useDateStyle.js';
import { getMeta, setMeta } from '../db/db.js';
import { logout } from '../services/auth.js';
import { session as sessionStore } from '../services/session.js';
import { cx } from '../utils/format.js';

/** The brand colour, shown as the app icon it gives. Native radios, so arrow keys work. */
function BrandPicker({ value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium text-fg-2">Colour</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {Object.entries(BRANDS).map(([id, b]) => (
          <label
            key={id}
            className={cx(
              'card flex cursor-pointer items-center gap-3 p-3 transition-shadow duration-150 ease-out has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-fg',
              value === id ? 'ring-2 ring-fg' : 'hover:ring-1 hover:ring-line-strong',
            )}
          >
            <input type="radio" name="brand" value={id} checked={value === id} onChange={() => onChange(id)} className="sr-only" />
            <BrandMark brand={id} className="size-10 rounded-[10px]" />
            <span className="min-w-0">
              <span className="block text-[15px] font-medium">{b.name}</span>
              <span className="block truncate text-xs text-fg-3">{b.hint}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-sm text-fg-3">Sets the app icon too. An app already installed keeps the icon it was installed with</p>
    </fieldset>
  );
}

function Row({ icon: Icon, label, value, to, onClick, children, tone }) {
  const Tag = to ? Link : onClick ? 'button' : 'div';
  const interactive = Boolean(to || onClick);
  return (
    <Tag
      to={to}
      onClick={onClick}
      type={onClick ? 'button' : undefined}
      className={cx('flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left', interactive && 'row-link', tone === 'danger' && 'text-danger')}
    >
      <Icon className={cx('size-[18px] shrink-0', tone === 'danger' ? 'text-danger' : 'text-fg-3')} strokeWidth={1.5} aria-hidden="true" />
      <span className="flex-1">{label}</span>
      {children}
      {value && <span className="truncate text-sm text-fg-2">{value}</span>}
      {interactive && <ChevronRight className="size-4 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />}
    </Tag>
  );
}

export default function Settings() {
  const user = useSession()?.user;
  const { db, engine } = useData();
  const [theme, setTheme] = useTheme();
  const [brand, setBrand] = useBrand();
  const [dateStyle, setDateStyle] = useDateStyle();
  const { status: installStatus, install, isIOS } = useInstallPrompt();
  const sync = useSyncSummary();
  const toast = useToast();
  const navigate = useNavigate();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [editName, setEditName] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [nameError, setNameError] = useState(null);
  const [iosHelp, setIosHelp] = useState(false);
  const [currencyOpen, setCurrencyOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', error: null, busy: false });
  const currency = user?.currency || 'NPR';

  /** Profile changes apply instantly and sync like everything else. */
  async function updateProfile(patch) {
    sessionStore.update({ user: patch });
    const pending = (await getMeta(db, 'profilePatch')) || {};
    await setMeta(db, 'profilePatch', { ...pending, ...patch });
    engine.request(0);
  }

  const unsynced = sync.pending + sync.failed;

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Settings" />

      <div className="space-y-8">
        <Section title="Account">
          <div className="list">
            <Row
              icon={UserRound}
              label="Name"
              value={user?.name}
              onClick={() => {
                setName(user?.name || '');
                setNameError(null);
                setEditName(true);
              }}
            />
            <Row icon={AtSign} label="Email" value={user?.email} />
            <Row
              icon={KeyRound}
              label="Password"
              onClick={() => {
                setPw({ current: '', next: '', error: null, busy: false });
                setPasswordOpen(true);
              }}
            />
            <Row
              icon={Coins}
              label="Currency"
              value={`${currency} · ${CURRENCIES.find((c) => c.code === currency)?.label ?? ''}`}
              onClick={() => setCurrencyOpen(true)}
            />
          </div>
        </Section>

        <Section title="Appearance">
          <BrandPicker value={brand} onChange={setBrand} />
          <p className="mt-5 mb-2 text-sm font-medium text-fg-2">Theme</p>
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
          <p className="mt-5 mb-2 text-sm font-medium text-fg-2">Dates</p>
          <Segmented
            label="Dates"
            value={dateStyle}
            onChange={setDateStyle}
            options={[
              { value: 'both', label: 'Both' },
              { value: 'bs', label: 'Nepali (BS)' },
              { value: 'ad', label: 'English' },
            ]}
          />
          <p className="mt-2 text-sm text-fg-3">Today is {formatBS(todayISO())} in Bikram Sambat</p>
        </Section>

        <Section title="Data">
          <div className="list">
            <Row icon={Tags} label="Categories" to="/settings/categories" />
            <Row icon={RefreshCw} label="Sync status" to="/sync" value={sync.label} />
          </div>
        </Section>

        <Section title="App">
          <div className="list">
            {installStatus === 'installed' ? (
              <Row icon={Smartphone} label="Installed as an app" value="Updates install automatically" />
            ) : installStatus === 'available' ? (
              <Row icon={Download} label="Install SpendWise" onClick={() => install().then((ok) => ok && toast('SpendWise installed'))} />
            ) : isIOS ? (
              <Row icon={Download} label="Add to Home Screen" onClick={() => setIosHelp(true)} />
            ) : (
              <Row icon={Smartphone} label="Install" value="Browser menu, then Install app" />
            )}
            <Row icon={LogOut} label="Log out" onClick={() => setConfirmLogout(true)} tone="danger" />
          </div>
          <p className="num mt-4 text-center text-xs text-fg-3">SpendWise {__APP_VERSION__}</p>
        </Section>
      </div>

      <Sheet open={editName} onClose={() => setEditName(false)} title="Your name">
        <form
          className="space-y-4"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (!name.trim()) return setNameError('Enter your name');
            try {
              await updateProfile({ name: name.trim() });
              setEditName(false);
              toast('Name updated');
            } catch {
              toast('Could not save your name', { tone: 'error' });
            }
          }}
        >
          <TextField
            label="Name"
            value={name}
            onChange={(v) => {
              setName(v);
              setNameError(null);
            }}
            maxLength={60}
            autoComplete="name"
            error={nameError}
            required
          />
          <button type="submit" className="btn btn-primary w-full">
            Save
          </button>
        </form>
      </Sheet>

      <Sheet open={passwordOpen} onClose={pw.busy ? () => {} : () => setPasswordOpen(false)} title="Change password" description="You stay signed in here. Other devices are signed out and need the new password.">
        <form
          className="space-y-4"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (pw.next.length < 8) return setPw((p) => ({ ...p, error: 'Use a new password of at least 8 characters' }));
            setPw((p) => ({ ...p, busy: true, error: null }));
            try {
              const { data } = await api.post('/auth/me/password', { currentPassword: pw.current, newPassword: pw.next });
              sessionStore.update({ accessToken: data.accessToken, refreshToken: data.refreshToken, user: data.user });
              setPasswordOpen(false);
              toast('Password changed');
            } catch (err) {
              setPw((p) => ({ ...p, busy: false, error: errorMessage(err, 'Could not change your password') }));
            }
          }}
        >
          <PasswordField label="Current password" value={pw.current} onChange={(v) => setPw((p) => ({ ...p, current: v, error: null }))} autoComplete="current-password" required />
          <PasswordField label="New password" value={pw.next} onChange={(v) => setPw((p) => ({ ...p, next: v, error: null }))} autoComplete="new-password" required hint="At least 8 characters" />
          {pw.error && (
            <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
              {pw.error}
            </p>
          )}
          <button type="submit" className="btn btn-primary w-full" disabled={pw.busy || !pw.current || !pw.next}>
            Change password
          </button>
        </form>
      </Sheet>

      <CurrencySheet
        open={currencyOpen}
        onClose={() => setCurrencyOpen(false)}
        current={currency}
        onChangeCurrency={(code) => updateProfile({ currency: code })}
      />

      <Sheet open={iosHelp} onClose={() => setIosHelp(false)} title="Install on iPhone or iPad">
        <ol className="list-decimal space-y-2 pl-5 text-[15px] text-fg-2">
          <li>Open SpendWise in Safari</li>
          <li>Tap the Share button</li>
          <li>Choose Add to Home Screen</li>
        </ol>
      </Sheet>

      <ConfirmSheet
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        title="Log out?"
        confirmLabel={unsynced > 0 ? 'Log out and delete' : 'Log out'}
        message={
          unsynced > 0
            ? `${unsynced} ${unsynced === 1 ? 'change has' : 'changes have'} not reached the server yet. Logging out deletes ${unsynced === 1 ? 'it' : 'them'} from this device. Connect to the internet and let SpendWise sync first to keep ${unsynced === 1 ? 'it' : 'them'}.`
            : 'Your data is synced. It is removed from this device and downloaded again when you log back in.'
        }
        onConfirm={async () => {
          engine.stop();
          await logout();
          navigate('/login', { replace: true });
        }}
      />
    </div>
  );
}
