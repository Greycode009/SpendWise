import { Link, useSearchParams } from 'react-router-dom';
import { Section, Segmented } from '../../components/ui.jsx';
import { adminApi } from '../../services/admin.js';
import { AdminHeader, DayBars, Legend, LoadState, RefreshButton, Stat, ago, useAdminQuery } from './ui.jsx';

const SERIES = [
  { key: 'applied', name: 'Applied', color: 'var(--sw-income)' },
  { key: 'stale', name: 'Conflicts', color: 'var(--sw-warn)' },
  { key: 'rejected', name: 'Rejected', color: 'var(--sw-danger)' },
];
const ENTITY = { transactions: 'Entries', loans: 'Loans', repayments: 'Repayments', people: 'People', categories: 'Categories' };

export default function AdminSync() {
  const [params, setParams] = useSearchParams();
  const days = Number(params.get('days')) || 7;
  const query = useAdminQuery(() => adminApi.sync({ days }), [days]);

  return (
    <div className="mx-auto max-w-5xl">
      <AdminHeader title="Sync health" subtitle="Changes uploaded by devices and what the server did with them" actions={<RefreshButton query={query} />} />
      <Segmented
        className="mb-6 max-w-sm"
        size="sm"
        label="Period"
        value={days}
        onChange={(v) => setParams(v === 7 ? {} : { days: String(v) }, { replace: true })}
        options={[
          { value: 1, label: '24 hours' },
          { value: 7, label: '7 days' },
          { value: 30, label: '30 days' },
        ]}
      />
      <LoadState query={query}>
        {(d) => {
          const total = d.totals.applied + d.totals.stale + d.totals.rejected;
          const rate = total ? (d.totals.rejected / total) * 100 : 0;
          return (
            <div className="space-y-8">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Stat label="Changes received" value={total} hint={`Last one ${ago(d.lastOpAt).toLowerCase()}`} />
                <Stat label="Applied" value={d.totals.applied} tone="good" />
                <Stat label="Conflicts" value={d.totals.stale} hint="A newer edit already won" />
                <Stat label="Rejected" value={d.totals.rejected} tone={rate > 2 ? 'danger' : d.totals.rejected ? 'warn' : undefined} hint={`${rate.toFixed(rate && rate < 1 ? 2 : 1)}% of changes`} />
              </div>

              <Section title="Last 14 days">
                <div className="card p-4">
                  <DayBars data={d.daily} series={SERIES} height={220} />
                  <Legend series={SERIES} />
                </div>
              </Section>

              <div className="grid gap-8 lg:grid-cols-2">
                <Section title="By kind of record">
                  {d.byEntity.length === 0 ? (
                    <p className="card p-4 text-sm text-fg-2">No changes in this period</p>
                  ) : (
                    <div className="list">
                      <div className="grid grid-cols-[1fr_5rem_5rem_5rem] gap-2 px-4 py-2 text-xs font-medium text-fg-3">
                        <span>Record</span>
                        <span className="text-right">Applied</span>
                        <span className="text-right">Conflicts</span>
                        <span className="text-right">Rejected</span>
                      </div>
                      {d.byEntity.map((e) => (
                        <div key={e.entity} className="grid grid-cols-[1fr_5rem_5rem_5rem] gap-2 px-4 py-2.5 text-sm">
                          <span>{ENTITY[e.entity] || e.entity}</span>
                          <span className="num text-right">{e.applied.toLocaleString()}</span>
                          <span className="num text-right">{e.stale.toLocaleString()}</span>
                          <span className={`num text-right ${e.rejected ? 'text-danger' : ''}`}>{e.rejected.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
                <Section title="Most common rejections">
                  {d.topErrors.length === 0 ? (
                    <p className="card p-4 text-sm text-fg-2">No rejected changes in this period</p>
                  ) : (
                    <div className="list">
                      {d.topErrors.map((e) => (
                        <div key={e.error} className="flex items-start justify-between gap-4 px-4 py-2.5 text-sm">
                          <span className="min-w-0">{e.error}</span>
                          <span className="num shrink-0 text-fg-2">{e.count.toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </Section>
              </div>

              {d.usersWithMostRejections.length > 0 && (
                <Section title="Accounts with the most rejections">
                  <div className="list">
                    {d.usersWithMostRejections.map((u) => (
                      <Link key={u.userId} to={`/admin/users/${u.userId}`} className="row-link flex items-center justify-between gap-4 px-4 py-2.5 text-sm">
                        <span className="truncate">{u.email || 'Deleted account'}</span>
                        <span className="num shrink-0 text-danger">{u.count.toLocaleString()}</span>
                      </Link>
                    ))}
                  </div>
                </Section>
              )}

              {d.recentRejected.length > 0 && (
                <Section title="Latest rejections">
                  <div className="list">
                    {d.recentRejected.map((r) => (
                      <div key={r.opId} className="px-4 py-2.5">
                        <p className="text-sm">
                          <span className="font-medium capitalize">{r.action}</span> {ENTITY[r.entity]?.toLowerCase() || r.entity}
                          {' · '}
                          <Link to={`/admin/users/${r.user.id}`} className="text-accent-ink underline-offset-4 hover:underline">
                            {r.user.email}
                          </Link>
                          <span className="text-fg-3"> · {ago(r.processedAt)}</span>
                        </p>
                        <p className="text-sm text-danger">{r.error}</p>
                      </div>
                    ))}
                  </div>
                </Section>
              )}
            </div>
          );
        }}
      </LoadState>
    </div>
  );
}
