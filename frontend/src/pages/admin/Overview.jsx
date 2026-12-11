import { Link } from 'react-router-dom';
import { ChevronRight, CircleCheck, KeyRound, MailQuestion, RefreshCw, UserX } from 'lucide-react';
import { Avatar, Pill, Section } from '../../components/ui.jsx';
import { useSession } from '../../hooks/useSession.js';
import { adminApi } from '../../services/admin.js';
import { cx } from '../../utils/format.js';
import { AdminHeader, DayBars, LoadState, RefreshButton, Stat, ago, useAdminQuery } from './ui.jsx';

const link = 'text-sm font-medium text-accent-ink underline-offset-4 hover:underline';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

/** Things an admin may want to act on, most urgent first. Empty means all clear. */
function attentionItems(d) {
  const items = [];
  if (d.sync24h.rejected) {
    items.push({ icon: RefreshCw, tone: 'danger', text: `${d.sync24h.rejected} ${d.sync24h.rejected === 1 ? 'change was' : 'changes were'} rejected by sync today`, to: '/admin/sync?days=1', action: 'See why' });
  }
  if (d.attention.failedLogins24h) {
    const n = d.attention.failedLogins24h;
    items.push({ icon: KeyRound, tone: n >= 10 ? 'danger' : 'warn', text: `${n} failed ${n === 1 ? 'sign-in' : 'sign-ins'} in the last 24 hours`, to: '/admin/activity?action=auth.login_failed', action: 'Review' });
  }
  if (d.users.disabled) {
    items.push({ icon: UserX, tone: 'muted', text: `${d.users.disabled} disabled ${d.users.disabled === 1 ? 'account' : 'accounts'}`, to: '/admin/users?status=disabled', action: 'Show' });
  }
  if (d.attention.staleInvites) {
    items.push({ icon: MailQuestion, tone: 'muted', text: `${d.attention.staleInvites} shared-ledger ${d.attention.staleInvites === 1 ? 'invite has' : 'invites have'} waited over 30 days`, to: '/admin/system', action: 'Clean up' });
  }
  return items;
}

function Attention({ items }) {
  if (!items.length) {
    return (
      <div className="card flex items-center gap-3 p-4">
        <span className="grid size-9 place-items-center rounded-lg bg-accent-soft text-accent-ink">
          <CircleCheck className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <p className="text-[15px]">All clear. No failed syncs, suspicious sign-ins or disabled accounts</p>
      </div>
    );
  }
  return (
    <div className="list">
      {items.map((item) => (
        <Link key={item.text} to={item.to} className="row-link flex items-center gap-3 px-4 py-3">
          <span
            className={cx(
              'grid size-9 shrink-0 place-items-center rounded-lg',
              item.tone === 'danger' ? 'bg-danger-soft text-danger' : item.tone === 'warn' ? 'bg-warn-soft text-warn' : 'bg-raised text-fg-2',
            )}
          >
            <item.icon className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 text-[15px]">{item.text}</span>
          <span className="hidden text-sm text-fg-2 sm:block">{item.action}</span>
          <ChevronRight className="size-4 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
        </Link>
      ))}
    </div>
  );
}

export default function AdminOverview() {
  const user = useSession()?.user;
  const query = useAdminQuery(() => adminApi.overview());
  const first = user?.name?.split(' ')[0];
  return (
    <div className="mx-auto max-w-5xl">
      <AdminHeader title={first ? `${greeting()}, ${first}` : 'Overview'} subtitle="How SpendWise is doing. Counts only: nobody's amounts or entries are shown here" actions={<RefreshButton query={query} />} />
      <LoadState query={query}>
        {(d) => (
          <div className="space-y-8">
            <Section title="Needs attention">
              <Attention items={attentionItems(d)} />
            </Section>

            <Section title="Users" action={<Link to="/admin/users" className={link}>All users</Link>}>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Users" value={d.users.total} hint={`${d.users.admins} ${d.users.admins === 1 ? 'admin' : 'admins'} not counted`} />
                <Stat label="New this week" value={d.users.new7} hint={`${d.users.new30} in 30 days`} />
                <Stat label="Active today" value={d.users.active1} hint={`${d.users.active7} this week · ${d.users.active30} in 30 days`} />
                <Stat label="Signed-in devices" value={d.sessions.active} hint={d.users.disabled ? `${d.users.disabled} accounts disabled` : 'No disabled accounts'} />
              </div>
            </Section>

            <div className="grid gap-8 lg:grid-cols-2">
              <Section title="Sign-ups, last 30 days">
                <div className="card p-4">
                  <DayBars data={d.signups} series={[{ key: 'count', name: 'Sign-ups', color: 'var(--sw-accent)' }]} />
                </div>
              </Section>
              <Section title="Users signing in, last 30 days">
                <div className="card p-4">
                  <DayBars data={d.logins} series={[{ key: 'count', name: 'Users', color: 'var(--sw-fg-3)' }]} />
                </div>
              </Section>
            </div>

            <Section title="What people keep in SpendWise">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Entries" value={d.records.transactions} />
                <Stat label="Loans" value={d.records.loans} hint={`${d.records.repayments.toLocaleString()} repayments`} />
                <Stat label="People in ledgers" value={d.records.people} />
                <Stat label="Shared ledgers" value={d.sharing.linksAccepted} hint={`${d.sharing.linksPending} invites · ${d.sharing.settlementsPending} payments to confirm`} />
              </div>
            </Section>

            <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
              <Section title="Newest users">
                {d.recentUsers.length === 0 ? (
                  <p className="card p-4 text-sm text-fg-2">Nobody has signed up yet</p>
                ) : (
                  <div className="list">
                    {d.recentUsers.map((u) => (
                      <Link key={u.id} to={`/admin/users/${u.id}`} className="row-link flex items-center gap-3 px-4 py-3">
                        <Avatar name={u.name} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-medium">{u.name}</span>
                          <span className="block truncate text-sm text-fg-2">{u.email}</span>
                        </span>
                        {u.disabledAt && <Pill tone="failed">Disabled</Pill>}
                        <span className="hidden shrink-0 text-sm text-fg-3 sm:block">Joined {ago(u.createdAt).toLowerCase()}</span>
                        <ChevronRight className="size-4 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                )}
              </Section>
              <div className="space-y-8">
                <Section title="Sync today" action={<Link to="/admin/sync?days=1" className={link}>Details</Link>}>
                  <div className="grid grid-cols-3 gap-3">
                    <Stat label="Applied" value={d.sync24h.applied} />
                    <Stat label="Conflicts" value={d.sync24h.stale} />
                    <Stat label="Rejected" value={d.sync24h.rejected} tone={d.sync24h.rejected ? 'danger' : undefined} />
                  </div>
                </Section>
                <Section title="Currencies">
                  <div className="list">
                    {d.currencies.length === 0 && <p className="p-4 text-sm text-fg-2">No users yet</p>}
                    {d.currencies.map((c) => (
                      <div key={c.currency} className="flex h-11 items-center justify-between px-4 text-sm">
                        <span className="num">{c.currency}</span>
                        <span className="num text-fg-2">
                          {c.users.toLocaleString()} {c.users === 1 ? 'user' : 'users'}
                        </span>
                      </div>
                    ))}
                  </div>
                </Section>
              </div>
            </div>
          </div>
        )}
      </LoadState>
    </div>
  );
}
