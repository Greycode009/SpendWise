import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, RefreshCw } from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';
import { useSyncSummary } from '../components/SyncBadge.jsx';
import { Pill, Section } from '../components/ui.jsx';
import { useData, useSyncState } from '../hooks/useData.jsx';
import { useOutboxStats } from '../hooks/useFinance.js';
import { useOnline } from '../hooks/useOnline.js';
import { useSession } from '../hooks/useSession.js';
import { cx, timeAgo } from '../utils/format.js';

const ENTITY_LABEL = { transactions: 'Entry', people: 'Person', loans: 'Loan', repayments: 'Repayment', categories: 'Category' };

function describe(op) {
  const d = op.data || {};
  const what = ENTITY_LABEL[op.entity] || op.entity;
  if (op.action === 'delete') return `Delete ${what.toLowerCase()}`;
  return `${what}: ${d.description || d.name || d.note || (d.amount ? (d.amount / 100).toLocaleString() : '') || 'no details'}`;
}

export default function SyncStatus() {
  const { engine } = useData();
  const state = useSyncState();
  const stats = useOutboxStats();
  const summary = useSyncSummary();
  const online = useOnline();
  const session = useSession();
  const [busy, setBusy] = useState(false);

  const ops = stats?.ops || [];

  const StatusIcon = summary.icon;
  const healthy = summary.key === 'synced';

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Sync status" back="/settings" />

      <div className="card p-6">
        <div className="flex flex-wrap items-center gap-4">
          <span
            className={cx(
              'grid size-10 shrink-0 place-items-center rounded-lg',
              healthy ? 'bg-accent-soft text-accent-ink' : summary.tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-raised text-fg-2',
            )}
            aria-hidden="true"
          >
            {healthy ? <CircleCheck className="size-5" strokeWidth={1.5} /> : <StatusIcon className={cx('size-5', summary.spin && 'animate-spin')} strokeWidth={1.5} />}
          </span>
          <div className="min-w-0 flex-1" role="status">
            <p className="font-medium">{summary.label}</p>
            <p className="text-sm text-fg-2">
              {online ? 'Online' : 'Offline'} · last synced {timeAgo(state.lastSyncedAt)}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!online || busy || session?.expired}
            onClick={async () => {
              setBusy(true);
              await engine.retryAll().finally(() => setBusy(false));
            }}
          >
            <RefreshCw className={cx('size-4', (busy || state.phase === 'syncing') && 'animate-spin')} strokeWidth={1.5} aria-hidden="true" /> Sync now
          </button>
        </div>
        {state.lastError && (
          <p className="mt-4 rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
            {state.lastError}
          </p>
        )}
        {session?.expired && (
          <p className="mt-4 text-sm text-fg-2">
            Your session expired.{' '}
            <Link to="/login?reauth=1" className="font-medium text-accent-ink underline underline-offset-4">
              Sign in again
            </Link>{' '}
            to resume syncing. Nothing on this device is lost.
          </p>
        )}
      </div>

      <Section title={`Waiting to sync (${ops.length})`} className="mt-8">
        {ops.length === 0 ? (
          <p className="card p-4 text-sm text-fg-2">Everything on this device has reached the server</p>
        ) : (
          <div className="list">
            {ops.map((op) => (
              <div key={op.seq} className="flex items-start gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-medium">{describe(op)}</p>
                  <p className="num text-xs text-fg-3">
                    {new Date(op.createdAt).toLocaleString()}
                    {op.attempts > 0 && ` · ${op.attempts} ${op.attempts > 1 ? 'attempts' : 'attempt'}`}
                  </p>
                  {op.error && <p className="mt-1 text-sm text-danger">{op.error}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <Pill tone={op.status === 'failed' ? 'failed' : 'pending'}>
                    {op.status === 'failed' ? (op.permanent ? 'Failed' : 'Retrying') : op.status === 'syncing' ? 'Syncing' : 'Pending'}
                  </Pill>
                  {op.permanent && (
                    <button type="button" className="btn btn-danger-ghost btn-sm h-8" onClick={() => engine.discard(op.seq)}>
                      Discard change
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="How sync works" className="mt-8">
        <div className="card space-y-2 p-5 text-[15px] text-fg-2">
          <p>Everything you add is saved on this device first, so SpendWise works without internet.</p>
          <p>When you are online, changes go to your account automatically and changes from your other devices come down.</p>
          <p>
            A change marked Failed was rejected by the server, for example a repayment for a loan deleted on another device. Discard it to restore the server version.
          </p>
        </div>
      </Section>
    </div>
  );
}
