import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Search, UserPlus, Users as UsersIcon } from 'lucide-react';
import { CURRENCIES } from '@spendwise/shared';
import { Avatar, EmptyState, Pill, Segmented, Sheet, Spinner } from '../../components/ui.jsx';
import { PasswordField, TextField } from '../../components/fields.jsx';
import { useToast } from '../../components/Toast.jsx';
import { adminApi } from '../../services/admin.js';
import { errorMessage } from '../../services/api.js';
import { AdminHeader, LoadState, OneTimePassword, Pager, SelectField, ago, useAdminQuery } from './ui.jsx';

const LIMIT = 50;

function CreateUserSheet({ open, onClose, onCreated, defaultRole = 'user' }) {
  const empty = { name: '', email: '', currency: 'NPR', role: defaultRole, password: '' };
  const [form, setForm] = useState(empty);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(null);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    if (open) {
      setForm(empty);
      setError(null);
      setCreated(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <Sheet open={open} onClose={busy ? () => {} : onClose} title={created ? 'Account created' : form.role === 'admin' ? 'New admin' : 'New user'}>
      {created ? (
        <div className="space-y-4">
          {created.temporaryPassword ? (
            <OneTimePassword email={created.user.email} password={created.temporaryPassword} />
          ) : (
            <p className="text-sm text-fg-2">{created.user.email} can sign in with the password you chose.</p>
          )}
          <button type="button" className="btn btn-primary w-full" onClick={onClose}>
            Done
          </button>
        </div>
      ) : (
        <form
          className="space-y-4"
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (!form.name.trim() || !form.email.trim()) return setError('Enter a name and an email');
            if (form.password && form.password.length < 8) return setError('A password needs at least 8 characters');
            setBusy(true);
            setError(null);
            try {
              const result = await adminApi.createUser({ ...form, password: form.password || undefined });
              setCreated(result);
              onCreated(result.user);
            } catch (err) {
              setError(errorMessage(err, 'Could not create the account'));
            } finally {
              setBusy(false);
            }
          }}
        >
          <TextField label="Name" value={form.name} onChange={set('name')} maxLength={60} required />
          <TextField label="Email" type="email" value={form.email} onChange={set('email')} autoComplete="off" required />
          <div>
            <p className="field-label">Kind of account</p>
            <Segmented
              label="Kind of account"
              value={form.role}
              onChange={set('role')}
              options={[
                { value: 'user', label: 'User' },
                { value: 'admin', label: 'Admin' },
              ]}
            />
            <p className="mt-2 text-sm text-fg-3">
              {form.role === 'admin' ? 'Signs in to this console only. Admins cannot keep a ledger' : 'Uses the SpendWise app to track their money'}
            </p>
          </div>
          {form.role === 'user' && (
            <SelectField label="Currency" value={form.currency} onChange={set('currency')} options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.code} — ${c.label}` }))} />
          )}
          <PasswordField label="Password (optional)" value={form.password} onChange={set('password')} autoComplete="new-password" hint="Leave empty to get a one-time password to hand over" />
          {error && (
            <p className="rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary w-full" disabled={busy}>
            {busy && <Spinner className="size-4" label="Creating" />}
            Create account
          </button>
        </form>
      )}
    </Sheet>
  );
}

export default function AdminUsers() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const status = params.get('status') || '';
  const role = params.get('role') === 'admin' ? 'admin' : 'user';
  const admins = role === 'admin';
  const sort = params.get('sort') || 'newest';
  const offset = Number(params.get('offset')) || 0;
  const [search, setSearch] = useState(q);
  const [creating, setCreating] = useState(false);
  const toast = useToast();

  const update = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === '' || v == null || (k === 'sort' && v === 'newest') || (k === 'role' && v === 'user') || (k === 'offset' && !v)) next.delete(k);
      else next.set(k, String(v));
    }
    setParams(next, { replace: true });
  };

  // Search as you type, after a short pause.
  useEffect(() => {
    if (search === q) return undefined;
    const t = setTimeout(() => update({ q: search.trim(), offset: 0 }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const query = useAdminQuery(
    () => adminApi.users({ q: q || undefined, status: status || undefined, role, sort, limit: LIMIT, offset }),
    [q, status, role, sort, offset],
  );

  return (
    <div className="mx-auto max-w-5xl">
      <AdminHeader
        title={admins ? 'Admins' : 'Users'}
        subtitle={
          query.data
            ? admins
              ? `${query.data.total.toLocaleString()} ${query.data.total === 1 ? 'admin runs' : 'admins run'} SpendWise`
              : `${query.data.total.toLocaleString()} ${query.data.total === 1 ? 'person uses' : 'people use'} SpendWise`
            : ' '
        }
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <UserPlus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
            <span className="hidden sm:inline">{admins ? 'New admin' : 'New user'}</span>
          </button>
        }
      />

      <Segmented
        className="mb-4 max-w-xs"
        size="sm"
        label="Kind of account"
        value={role}
        onChange={(v) => update({ role: v, status: '', offset: 0 })}
        options={[
          { value: 'user', label: 'Users' },
          { value: 'admin', label: 'Admins' },
        ]}
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_auto_auto]">
        <label className="relative block">
          <span className="sr-only">Search by name or email</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
          <input type="search" className="input pl-9" placeholder="Search name or email" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <select className="input sm:w-36" aria-label="Status" value={status} onChange={(e) => update({ status: e.target.value, offset: 0 })}>
          <option value="">Any status</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
        <select className="input sm:w-40" aria-label="Sort" value={sort} onChange={(e) => update({ sort: e.target.value, offset: 0 })}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="seen">Recently active</option>
          <option value="name">Name</option>
          <option value="email">Email</option>
        </select>
      </div>

      <LoadState query={query}>
        {(d) =>
          d.data.length === 0 ? (
            <EmptyState
              icon={UsersIcon}
              title={q || status ? 'Nobody matches' : admins ? 'No other admins' : 'No users yet'}
              text={q || status ? 'Try another search or clear the filters' : admins ? 'Add one with New admin' : 'People who sign up appear here'}
            />
          ) : (
            <>
              <div className="list" aria-busy={query.loading}>
                <div className={`hidden gap-4 px-4 py-2 text-xs font-medium text-fg-3 md:grid ${admins ? 'grid-cols-[minmax(0,1fr)_8rem_1rem]' : 'grid-cols-[minmax(0,1fr)_7rem_7rem_8rem_1rem]'}`}>
                  <span>{admins ? 'Admin' : 'User'}</span>
                  {!admins && <span className="text-right">Entries</span>}
                  {!admins && <span className="text-right">Loans</span>}
                  <span className="text-right">Last active</span>
                  <span />
                </div>
                {d.data.map((u) => (
                  <Link
                    key={u.id}
                    to={`/admin/users/${u.id}`}
                    className={`row-link grid grid-cols-[minmax(0,1fr)_1rem] items-center gap-4 px-4 py-3 ${admins ? 'md:grid-cols-[minmax(0,1fr)_8rem_1rem]' : 'md:grid-cols-[minmax(0,1fr)_7rem_7rem_8rem_1rem]'}`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Avatar name={u.name} size="sm" />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[15px] font-medium">{u.name}</span>
                          {u.disabledAt && <Pill tone="failed">Disabled</Pill>}
                        </span>
                        <span className="block truncate text-sm text-fg-2">{u.email}</span>
                        <span className="block text-xs text-fg-3 md:hidden">
                          {admins ? '' : `${u.counts.transactions.toLocaleString()} entries · `}active {ago(u.lastSeenAt).toLowerCase()}
                        </span>
                      </span>
                    </span>
                    {!admins && <span className="num hidden text-right text-sm md:block">{u.counts.transactions.toLocaleString()}</span>}
                    {!admins && <span className="num hidden text-right text-sm md:block">{u.counts.loans.toLocaleString()}</span>}
                    <span className="hidden text-right text-sm text-fg-2 md:block">{ago(u.lastSeenAt)}</span>
                    <ChevronRight className="size-4 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
                  </Link>
                ))}
              </div>
              <Pager total={d.total} limit={d.limit} offset={d.offset} onChange={(o) => update({ offset: o })} />
            </>
          )
        }
      </LoadState>

      <CreateUserSheet
        defaultRole={role}
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(user) => {
          toast(`Created ${user.email}`);
          query.reload();
        }}
      />
    </div>
  );
}
