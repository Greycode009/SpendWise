import { Link } from 'react-router-dom';
import { TriangleAlert, Cloud, CloudOff, CloudUpload, LogIn, RefreshCw } from 'lucide-react';
import { useOutboxStats } from '../hooks/useFinance.js';
import { useSyncState } from '../hooks/useData.jsx';
import { useOnline } from '../hooks/useOnline.js';
import { useSession } from '../hooks/useSession.js';
import { cx } from '../utils/format.js';

/** Derive a single display state from connectivity, engine phase and the outbox. */
export function useSyncSummary() {
  const online = useOnline();
  const state = useSyncState();
  const stats = useOutboxStats();
  const session = useSession();
  const pending = stats?.pending ?? 0;
  const failed = stats?.failed ?? 0;

  if (session?.expired) return { key: 'paused', label: 'Sign in to sync', icon: LogIn, tone: 'warn', pending, failed };
  if (!online || state.phase === 'offline')
    return { key: 'offline', label: pending ? `Offline · ${pending} to sync` : 'Offline', icon: CloudOff, tone: 'muted', pending, failed };
  if (failed) return { key: 'failed', label: `${failed} failed`, icon: TriangleAlert, tone: 'danger', pending, failed };
  if (state.phase === 'syncing') return { key: 'syncing', label: 'Syncing', icon: RefreshCw, tone: 'muted', spin: true, pending, failed };
  if (state.phase === 'paused') return { key: 'paused', label: 'Sync paused', icon: LogIn, tone: 'warn', pending, failed };
  if (state.phase === 'error') return { key: 'error', label: 'Sync error', icon: TriangleAlert, tone: 'danger', pending, failed };
  if (pending) return { key: 'pending', label: `${pending} pending`, icon: CloudUpload, tone: 'warn', pending, failed };
  return { key: 'synced', label: 'Synced', icon: Cloud, tone: 'ok', pending, failed };
}

const TONES = {
  muted: 'text-fg-3',
  warn: 'text-warn',
  danger: 'text-danger',
  ok: 'text-fg-3',
};

/** Live sync state: a dot that is green when synced, plus a short word. */
export default function SyncBadge({ className }) {
  const s = useSyncSummary();
  const Icon = s.icon;
  return (
    <Link
      to="/sync"
      className={cx('inline-flex h-8 items-center gap-2 rounded-lg px-2 text-sm font-medium transition-colors duration-150 ease-out hover:bg-raised', TONES[s.tone], className)}
      aria-label={`Sync status: ${s.label}`}
      data-sync-state={s.key}
    >
      {s.key === 'synced' ? (
        <span className="relative flex size-2" aria-hidden="true">
          <span className="size-2 rounded-full bg-income" />
        </span>
      ) : (
        <Icon className={cx('size-4', s.spin && 'animate-spin')} strokeWidth={1.5} aria-hidden="true" />
      )}
      {/* On narrow phones the word gives way to the page title; the aria-label still says it. */}
      <span className={cx(s.key === 'synced' ? '' : 'max-[400px]:hidden')}>{s.label}</span>
    </Link>
  );
}
