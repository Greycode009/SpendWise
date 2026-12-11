import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History, Search } from 'lucide-react';
import { EmptyState } from '../../components/ui.jsx';
import { adminApi } from '../../services/admin.js';
import { AdminHeader, AuditRow, LoadState, Pager, RefreshButton, actionLabel, useAdminQuery } from './ui.jsx';

const LIMIT = 50;
const GROUPS = [
  { value: '', label: 'Everything' },
  { value: 'admin.', label: 'Admin actions' },
  { value: 'auth.login_failed', label: 'Failed sign-ins' },
  { value: 'auth.', label: 'Sign-ins and sign-ups' },
];

export default function AdminActivity() {
  const [params, setParams] = useSearchParams();
  const action = params.get('action') || '';
  const q = params.get('q') || '';
  const offset = Number(params.get('offset')) || 0;
  const [search, setSearch] = useState(q);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) (v ? next.set(k, String(v)) : next.delete(k));
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if (search === q) return undefined;
    const t = setTimeout(() => update({ q: search.trim(), offset: 0 }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const query = useAdminQuery(() => adminApi.audit({ action: action || undefined, q: q || undefined, limit: LIMIT, offset }), [action, q, offset]);
  const known = new Set(GROUPS.map((g) => g.value));
  const specific = (query.data?.actions || []).filter((a) => !known.has(a.action));

  return (
    <div className="mx-auto max-w-5xl">
      <AdminHeader title="Activity" subtitle="Sign-ins and every admin action, kept for a year" actions={<RefreshButton query={query} />} />
      <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_16rem]">
        <label className="relative block">
          <span className="sr-only">Search by email or IP address</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
          <input type="search" className="input pl-9" placeholder="Search email or IP address" value={search} onChange={(e) => setSearch(e.target.value)} />
        </label>
        <select className="input" aria-label="Kind of activity" value={action} onChange={(e) => update({ action: e.target.value, offset: 0 })}>
          {GROUPS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
          {specific.length > 0 && (
            <optgroup label="One kind">
              {specific.map((a) => (
                <option key={a.action} value={a.action}>
                  {actionLabel(a.action)} ({a.count.toLocaleString()})
                </option>
              ))}
            </optgroup>
          )}
        </select>
      </div>
      <LoadState query={query}>
        {(d) =>
          d.data.length === 0 ? (
            <EmptyState icon={History} title="Nothing recorded" text={q || action ? 'Nothing matches these filters' : 'Sign-ins and admin actions appear here'} />
          ) : (
            <>
              <div className="list" aria-busy={query.loading}>
                {d.data.map((entry) => (
                  <AuditRow key={entry.id} entry={entry} />
                ))}
              </div>
              <Pager total={d.total} limit={d.limit} offset={d.offset} onChange={(o) => update({ offset: o })} />
            </>
          )
        }
      </LoadState>
    </div>
  );
}
