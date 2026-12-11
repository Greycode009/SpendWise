import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Ban, CircleCheck, KeyRound, LogOut, Pencil, Shield, ShieldOff, Trash2 } from 'lucide-react';
import { Avatar, ConfirmSheet, Pill, Section, Sheet, Spinner } from '../../components/ui.jsx';
import { TextField } from '../../components/fields.jsx';
import { useToast } from '../../components/Toast.jsx';
import { useSession } from '../../hooks/useSession.js';
import { adminApi } from '../../services/admin.js';
import { errorMessage } from '../../services/api.js';
import { cx } from '../../utils/format.js';
import { AdminHeader, AuditRow, Facts, LoadState, OneTimePassword, RefreshButton, Stat, ago, dateOnly, dateTime, device, useAdminQuery } from './ui.jsx';

/** A form inside a sheet with a busy state and an error line. */
function FormSheet({ open, onClose, title, description, submitLabel, danger, canSubmit = true, onSubmit, children }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  return (
    <Sheet
      open={open}
      onClose={busy ? () => {} : () => (setError(null), onClose())}
      title={title}
      description={description}
    >
      <form
        className="space-y-4"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await onSubmit();
          } catch (err) {
            setError(errorMessage(err, 'That did not work. Try again'));
          } finally {
            setBusy(false);
          }
        }}
      >
        {children}
        {error && (
          <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={cx('btn w-full', danger ? 'btn-danger' : 'btn-primary')} disabled={busy || !canSubmit}>
          {busy && <Spinner className="size-4" label="Working" />}
          {submitLabel}
        </button>
      </form>
    </Sheet>
  );
}

function ActionButton({ icon: Icon, children, onClick, tone }) {
  return (
    <button type="button" onClick={onClick} className={cx('btn btn-sm', tone === 'danger' ? 'btn-danger-ghost' : 'btn-secondary')}>
      <Icon className="size-4" strokeWidth={1.5} aria-hidden="true" />
      {children}
    </button>
  );
}

export default function AdminUserDetail() {
  const { id } = useParams();
  const me = useSession()?.user;
  const navigate = useNavigate();
  const toast = useToast();
  const query = useAdminQuery(() => adminApi.user(id), [id]);
  const [sheet, setSheet] = useState(null); // edit | disable | delete | role | reset | signout | password
  const [form, setForm] = useState({});
  const [password, setPassword] = useState(null);
  const close = () => setSheet(null);
  const isSelf = me?.id === id;

  async function act(promise, message) {
    await promise;
    toast(message);
    close();
    query.reload();
  }

  return (
    <div className="mx-auto max-w-5xl">
      <AdminHeader title={query.data?.user.name || 'Account'} subtitle={query.data?.user.email} back={query.data?.user.role === 'admin' ? '/admin/users?role=admin' : '/admin/users'} actions={<RefreshButton query={query} />} />
      <LoadState query={query}>
        {({ user, counts, sessions, sync, activity }) => {
          const isAdmin = user.role === 'admin';
          return (
          <div className="space-y-8">
            <div className="card flex flex-wrap items-center gap-4 p-5">
              <Avatar name={user.name} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-lg font-medium">{user.name}</p>
                  {isAdmin && <span className="rounded bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent-ink">Admin</span>}
                  {user.disabledAt ? <Pill tone="failed">Disabled</Pill> : <Pill tone="settled">Active</Pill>}
                  {isSelf && <span className="text-xs text-fg-3">You</span>}
                </div>
                <p className="truncate text-sm text-fg-2">{user.email}</p>
                {user.disabledAt && (
                  <p className="mt-1 text-sm text-danger">
                    Disabled {dateTime(user.disabledAt)}
                    {user.disabledReason && ` · ${user.disabledReason}`}
                  </p>
                )}
              </div>
              <div className="flex w-full flex-wrap gap-2 xl:w-auto">
                <ActionButton
                  icon={Pencil}
                  onClick={() => {
                    setForm({ name: user.name, email: user.email });
                    setSheet('edit');
                  }}
                >
                  Edit
                </ActionButton>
                {!isSelf && (
                  <ActionButton icon={user.role === 'admin' ? ShieldOff : Shield} onClick={() => setSheet('role')}>
                    {user.role === 'admin' ? 'Remove admin' : 'Make admin'}
                  </ActionButton>
                )}
                {!isSelf && <ActionButton icon={KeyRound} onClick={() => setSheet('reset')}>Reset password</ActionButton>}
                {!isSelf && user.role !== 'admin' &&
                  (user.disabledAt ? (
                    <ActionButton icon={CircleCheck} onClick={() => act(adminApi.enable(id), 'Account enabled')}>
                      Enable
                    </ActionButton>
                  ) : (
                    <ActionButton
                      icon={Ban}
                      tone="danger"
                      onClick={() => {
                        setForm({ reason: '' });
                        setSheet('disable');
                      }}
                    >
                      Disable
                    </ActionButton>
                  ))}
              </div>
            </div>

            {isAdmin ? (
              <p className="card p-4 text-sm text-fg-2">
                Admin account. It signs in to this console only and has no ledger.
                {counts.transactions + counts.loans > 0 &&
                  ` Its earlier ledger (${counts.transactions.toLocaleString()} entries, ${counts.loans.toLocaleString()} loans) is kept and comes back if the admin role is removed.`}
              </p>
            ) : (
            <Section title="Data in this account">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Entries" value={counts.transactions} />
                <Stat label="Loans" value={counts.loans} hint={`${counts.repayments.toLocaleString()} repayments`} />
                <Stat label="People" value={counts.people} hint={`${counts.categories} categories`} />
                <Stat label="Shared ledgers" value={counts.ownedLinks + counts.receivedLinks} hint={`${counts.pendingSettlements} payments waiting`} />
              </div>
              <p className="mt-2 text-sm text-fg-3">Counts only. Amounts and descriptions stay private to the account holder</p>
            </Section>
            )}

            <div className="grid gap-8 lg:grid-cols-2">
              <Section title="Account">
                <Facts
                  rows={[
                    !isAdmin && ['Currency', user.currency],
                    ['Joined', dateTime(user.createdAt)],
                    ['Last sign-in', user.lastLoginAt ? dateTime(user.lastLoginAt) : 'Never'],
                    ['Last active', ago(user.lastSeenAt)],
                    ['Password changed', user.passwordChangedAt ? dateOnly(user.passwordChangedAt) : 'Never'],
                    !isAdmin && ['Deleted records kept for sync', counts.tombstones.toLocaleString()],
                  ]}
                />
              </Section>
              {!isAdmin && (
              <Section title="Sync, last 30 days">
                <div className="grid grid-cols-3 gap-3">
                  <Stat label="Applied" value={sync.last30d.applied} />
                  <Stat label="Conflicts" value={sync.last30d.stale} />
                  <Stat label="Rejected" value={sync.last30d.rejected} tone={sync.last30d.rejected ? 'danger' : undefined} />
                </div>
                <p className="mt-2 text-sm text-fg-3">Last synced {ago(sync.lastSyncAt).toLowerCase()}</p>
                {sync.recentRejected.length > 0 && (
                  <div className="list mt-3">
                    {sync.recentRejected.map((r) => (
                      <div key={r.opId} className="px-4 py-2.5">
                        <p className="text-sm">
                          <span className="font-medium capitalize">{r.action}</span> {r.entity}
                          <span className="text-fg-3"> · {ago(r.processedAt)}</span>
                        </p>
                        <p className="text-sm text-danger">{r.error}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
              )}
            </div>

            <Section
              title={`Signed-in devices (${sessions.length})`}
              action={
                sessions.length > 0 && (
                  <button type="button" className="btn btn-danger-ghost btn-sm" onClick={() => setSheet('signout')}>
                    <LogOut className="size-4" strokeWidth={1.5} aria-hidden="true" /> Sign out everywhere
                  </button>
                )
              }
            >
              {sessions.length === 0 ? (
                <p className="card p-4 text-sm text-fg-2">Not signed in on any device</p>
              ) : (
                <div className="list">
                  {sessions.map((s) => (
                    <div key={s.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-medium" title={s.userAgent || undefined}>
                          {device(s.userAgent)}
                        </p>
                        <p className="text-xs text-fg-3">
                          Signed in {dateTime(s.createdAt)} · expires {dateOnly(s.expiresAt)}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => act(adminApi.revokeSession(id, s.id), 'Device signed out').catch((err) => toast(errorMessage(err), { tone: 'error' }))}
                      >
                        Sign out
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Recent activity">
              {activity.length === 0 ? (
                <p className="card p-4 text-sm text-fg-2">Nothing recorded yet</p>
              ) : (
                <div className="list">
                  {activity.map((a) => (
                    <AuditRow key={a.id} entry={a} />
                  ))}
                </div>
              )}
            </Section>

            {!isSelf && user.role !== 'admin' && (
              <Section title="Danger zone">
                <div className="card flex flex-wrap items-center gap-4 border-danger/40 p-5">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">Delete this account</p>
                    <p className="text-sm text-fg-2">Removes the account and every entry, loan and person in it. This cannot be undone</p>
                  </div>
                  <ActionButton
                    icon={Trash2}
                    tone="danger"
                    onClick={() => {
                      setForm({ confirm: '' });
                      setSheet('delete');
                    }}
                  >
                    Delete account
                  </ActionButton>
                </div>
              </Section>
            )}

            <FormSheet
              open={sheet === 'edit'}
              onClose={close}
              title="Edit account"
              submitLabel="Save"
              onSubmit={() => act(adminApi.updateUser(id, { name: form.name?.trim(), email: form.email?.trim() }), 'Account updated')}
            >
              <TextField label="Name" value={form.name} onChange={(v) => setForm((f) => ({ ...f, name: v }))} maxLength={60} required />
              <TextField
                label="Email"
                type="email"
                value={form.email}
                onChange={(v) => setForm((f) => ({ ...f, email: v }))}
                hint="They sign in with the new email from now on"
                required
              />
            </FormSheet>

            <FormSheet
              open={sheet === 'disable'}
              onClose={close}
              title={`Disable ${user.email}?`}
              description="They are signed out of every device and cannot sign in. Their data is kept, and you can enable the account again at any time."
              submitLabel="Disable account"
              danger
              onSubmit={() => act(adminApi.disable(id, form.reason?.trim() || undefined), 'Account disabled')}
            >
              <TextField label="Reason (optional)" value={form.reason} onChange={(v) => setForm((f) => ({ ...f, reason: v }))} maxLength={200} hint="Only admins see this" />
            </FormSheet>

            <FormSheet
              open={sheet === 'delete'}
              onClose={close}
              title="Delete account permanently?"
              description={`Everything in ${user.email} is deleted for good: ${counts.transactions.toLocaleString()} entries, ${counts.loans.toLocaleString()} loans and ${counts.people.toLocaleString()} people. Shared ledgers with other accounts end.`}
              submitLabel="Delete for good"
              danger
              canSubmit={form.confirm?.trim().toLowerCase() === user.email}
              onSubmit={async () => {
                await adminApi.deleteUser(id, form.confirm.trim());
                toast('Account deleted');
                navigate('/admin/users', { replace: true });
              }}
            >
              <TextField label={`Type ${user.email} to confirm`} value={form.confirm} onChange={(v) => setForm((f) => ({ ...f, confirm: v }))} autoComplete="off" />
            </FormSheet>

            <ConfirmSheet
              open={sheet === 'role'}
              onClose={close}
              danger={user.role === 'admin'}
              title={user.role === 'admin' ? 'Remove admin access?' : 'Make this account an admin?'}
              message={
                user.role === 'admin'
                  ? `${user.email} becomes a regular user on their next request: the console closes and they get the money app${counts.transactions + counts.loans > 0 ? ', with their earlier ledger back' : ''}.`
                  : `${user.email} will manage every account, but can no longer use SpendWise for their own money: their ledger${counts.transactions ? ` (${counts.transactions.toLocaleString()} entries)` : ''} is hidden until the admin role is removed. To give someone admin access and keep their ledger, create a separate admin account instead.`
              }
              confirmLabel={user.role === 'admin' ? 'Remove admin' : 'Make admin'}
              onConfirm={() => act(adminApi.updateUser(id, { role: user.role === 'admin' ? 'user' : 'admin' }), 'Role changed').catch((err) => Promise.reject(new Error(errorMessage(err))))}
            />

            <ConfirmSheet
              open={sheet === 'signout'}
              onClose={close}
              title="Sign out of every device?"
              message="Changes not yet synced stay on their devices and upload after they sign in again."
              confirmLabel="Sign out everywhere"
              onConfirm={() => act(adminApi.signOut(id), 'Signed out everywhere').catch((err) => Promise.reject(new Error(errorMessage(err))))}
            />

            <ConfirmSheet
              open={sheet === 'reset'}
              onClose={close}
              danger={false}
              title="Reset password?"
              message={`Their current password stops working and ${user.email} is signed out everywhere. You get a one-time password to give them.`}
              confirmLabel="Reset password"
              onConfirm={async () => {
                try {
                  const { temporaryPassword } = await adminApi.resetPassword(id);
                  setPassword(temporaryPassword);
                  query.reload();
                } catch (err) {
                  throw new Error(errorMessage(err));
                }
              }}
            />

            <Sheet open={Boolean(password)} onClose={() => setPassword(null)} title="New one-time password">
              <OneTimePassword email={user.email} password={password || ''} />
              <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => setPassword(null)}>
                Done
              </button>
            </Sheet>
          </div>
          );
        }}
      </LoadState>
    </div>
  );
}
