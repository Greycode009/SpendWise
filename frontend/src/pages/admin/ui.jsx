/** Building blocks shared by the admin screens. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { goBack } from '../../utils/nav.js';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, RefreshCw, TriangleAlert } from 'lucide-react';
import { Spinner } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { cx } from '../../utils/format.js';

/** Load data from the admin API; reloads when `deps` change. */
export function useAdminQuery(load, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(load, deps);
  const reload = useCallback(async () => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await run();
      if (id === seq.current) setState({ data, error: null, loading: false });
    } catch (err) {
      if (id === seq.current) setState((s) => ({ ...s, error: errorMessage(err, 'Could not load this'), loading: false }));
    }
  }, [run]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { ...state, reload };
}

/**
 * Page title row for console screens. Names the browser tab too, which screen
 * readers announce on navigation.
 */
export function AdminHeader({ title, subtitle, back, actions }) {
  const navigate = useNavigate();
  useEffect(() => {
    if (typeof title === 'string') document.title = `${title} · SpendWise Admin`;
  }, [title]);
  return (
    <header className="mb-6 flex min-h-12 items-center gap-3">
      {back && (
        <button type="button" onClick={() => goBack(navigate, back)} className="btn btn-ghost btn-icon -ml-2 shrink-0" aria-label="Go back">
          <ArrowLeft className="size-5" strokeWidth={1.5} />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="font-display truncate text-[24px] leading-tight font-medium tracking-[-0.01em] sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 truncate text-sm text-fg-2">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}

/** Loading, error or content, with a retry button on errors. */
export function LoadState({ query, children, skeleton = 'h-64' }) {
  if (query.error && !query.data) {
    return (
      <div className="card flex flex-col items-center gap-3 px-6 py-10 text-center" role="alert">
        <TriangleAlert className="size-5 text-danger" strokeWidth={1.5} aria-hidden="true" />
        <p className="text-sm text-fg-2">{query.error}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={query.reload}>
          Try again
        </button>
      </div>
    );
  }
  if (!query.data) {
    return (
      <div className={cx('card grid place-items-center text-fg-3', skeleton)}>
        <Spinner />
      </div>
    );
  }
  return children(query.data);
}

export function RefreshButton({ query }) {
  return (
    <button type="button" className="btn btn-ghost btn-icon" onClick={query.reload} disabled={query.loading} aria-label="Refresh">
      <RefreshCw className={cx('size-[18px]', query.loading && 'animate-spin')} strokeWidth={1.5} />
    </button>
  );
}

/** A labelled figure. `tone` colours the number for states worth noticing. */
export function Stat({ label, value, hint, tone }) {
  return (
    <div className="card min-w-0 p-4">
      <p className="truncate text-sm text-fg-2">{label}</p>
      <p className={cx('num mt-1 text-2xl font-medium', tone === 'danger' && 'text-danger', tone === 'warn' && 'text-warn', tone === 'good' && 'text-income')}>
        {typeof value === 'number' ? value.toLocaleString() : value}
      </p>
      {hint && <p className="mt-1 truncate text-xs text-fg-3">{hint}</p>}
    </div>
  );
}

/** Label / value rows inside a card. */
export function Facts({ rows }) {
  return (
    <dl className="list">
      {rows.filter(Boolean).map(([label, value]) => (
        <div key={label} className="flex min-h-11 items-center justify-between gap-4 px-4 py-2.5">
          <dt className="text-sm text-fg-2">{label}</dt>
          <dd className="num min-w-0 truncate text-right text-sm">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

const TICK = { fontSize: 11, fill: 'var(--sw-fg-3)', fontFamily: 'var(--font-mono)' };
const shortDay = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

/**
 * Daily bars. `series` is [{ key, name, color }]; several series stack.
 * A text summary is given to screen readers instead of the drawing.
 */
export function DayBars({ data, series, height = 180 }) {
  const summary = data.map((d) => `${shortDay(d.day)}: ${series.map((s) => `${s.name} ${d[s.key]}`).join(', ')}`).join('; ');
  return (
    <figure>
      <figcaption className="sr-only">{summary}</figcaption>
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--sw-line)" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} tick={TICK} tickFormatter={shortDay} minTickGap={24} />
            <YAxis tickLine={false} axisLine={false} tick={TICK} allowDecimals={false} width={40} />
            <Tooltip
              cursor={{ fill: 'var(--sw-line)' }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-[0_8px_24px_rgb(0_0_0/0.08)]">
                    <p className="mb-1 font-medium">{shortDay(label)}</p>
                    {payload.map((p) => (
                      <p key={p.dataKey} className="flex items-center gap-2 text-fg-2">
                        <span className="size-2 rounded-full" style={{ backgroundColor: p.color }} />
                        {p.name} <span className="num text-fg">{p.value}</span>
                      </p>
                    ))}
                  </div>
                ) : null
              }
            />
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.name}
                stackId="a"
                fill={s.color}
                maxBarSize={18}
                radius={i === series.length - 1 ? [3, 3, 0, 0] : 0}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export function Legend({ series }) {
  return (
    <div className="mt-2 flex flex-wrap gap-4 text-xs text-fg-2">
      {series.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} aria-hidden="true" />
          {s.name}
        </span>
      ))}
    </div>
  );
}

export function Pager({ total, limit, offset, onChange }) {
  if (total <= limit) return null;
  const from = offset + 1;
  const to = Math.min(total, offset + limit);
  return (
    <div className="mt-4 flex items-center justify-between gap-2 text-sm text-fg-2">
      <span className="num">
        {from.toLocaleString()}–{to.toLocaleString()} of {total.toLocaleString()}
      </span>
      <div className="flex gap-2">
        <button type="button" className="btn btn-secondary btn-sm" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
          Previous
        </button>
        <button type="button" className="btn btn-secondary btn-sm" disabled={to >= total} onClick={() => onChange(offset + limit)}>
          Next
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ formatting

export const dateTime = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—');
export const dateOnly = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—');

export function ago(iso) {
  if (!iso) return 'Never';
  const sec = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (sec < 60) return 'Just now';
  if (sec < 3600) return `${Math.round(sec / 60)} min ago`;
  if (sec < 86_400) return `${Math.round(sec / 3600)} h ago`;
  if (sec < 30 * 86_400) return `${Math.round(sec / 86_400)} d ago`;
  return dateOnly(iso);
}

export function bytes(n) {
  if (n == null) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v < 10 && i > 0 ? 1 : 0)} ${units[i]}`;
}

export function duration(sec) {
  const d = Math.floor(sec / 86_400);
  const h = Math.floor((sec % 86_400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

/** A short device name from a user-agent string. */
export function device(ua) {
  if (!ua) return 'Unknown device';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : null;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : null;
  if (os || browser) return [browser, os].filter(Boolean).join(' on ');
  return ua.slice(0, 40);
}

const ACTION_LABELS = {
  'auth.register': 'Signed up',
  'auth.login': 'Signed in',
  'auth.login_failed': 'Sign-in failed',
  'auth.password_change': 'Changed password',
  'admin.user.create': 'Created account',
  'admin.user.update': 'Edited account',
  'admin.user.role': 'Changed role',
  'admin.user.disable': 'Disabled account',
  'admin.user.enable': 'Enabled account',
  'admin.user.sign_out': 'Signed out sessions',
  'admin.user.password_reset': 'Reset password',
  'admin.user.delete': 'Deleted account',
  'admin.maintenance': 'Ran housekeeping',
  'admin.settings': 'Changed app settings',
};
export const actionLabel = (a) => ACTION_LABELS[a] || a;
export const actionTone = (a) => (a === 'auth.login_failed' || a === 'admin.user.delete' || a === 'admin.user.disable' ? 'danger' : a.startsWith('admin.') ? 'accent' : 'muted');

/** Short description of an audit entry's details. */
export function detailText(entry) {
  const d = entry.details;
  if (!d) return null;
  if (entry.action === 'admin.maintenance') return `${d.task}: removed ${d.removed}${d.days ? `, older than ${d.days} days` : ''}`;
  if (entry.action === 'auth.login_failed') return d.reason === 'disabled' ? 'Account is disabled' : 'Wrong email or password';
  if (entry.action === 'admin.user.role') return `Now ${d.role}`;
  if (entry.action === 'admin.user.sign_out') return `${d.sessions} ${d.sessions === 1 ? 'session' : 'sessions'}`;
  if (entry.action === 'admin.user.disable') return d.reason ? `Reason: ${d.reason}` : null;
  if (entry.action === 'admin.user.update') return `Changed ${d.fields.join(', ')}${d.previousEmail ? ` (was ${d.previousEmail})` : ''}`;
  if (entry.action === 'admin.settings') return `Changed ${d.changed.join(', ')}`;
  if (entry.action === 'admin.user.delete' && d.records) {
    const n = Object.values(d.records).reduce((a, b) => a + b, 0);
    return `${n.toLocaleString()} records removed`;
  }
  return null;
}

/** Shows a one-time password once, with a copy button. */
export function OneTimePassword({ email, password }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3">
      <p className="text-sm text-fg-2">
        Give this password to <span className="font-medium text-fg">{email}</span> privately. It is shown only once; they can change it in Settings after signing in.
      </p>
      <div className="flex items-center gap-2 rounded-lg border border-line-strong bg-raised p-3">
        <code className="num flex-1 text-lg tracking-wider select-all">{password}</code>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(password);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  );
}

export function SelectField({ label, value, onChange, options }) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** One audit log entry. */
export function AuditRow({ entry, showTarget = true }) {
  const tone = actionTone(entry.action);
  const detail = detailText(entry);
  const self = entry.actorId && entry.actorId === entry.targetUserId;
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <span
        className={cx('mt-1.5 size-2 shrink-0 rounded-full', tone === 'danger' ? 'bg-danger' : tone === 'accent' ? 'bg-accent' : 'bg-fg-3')}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <p className="text-[15px]">
          <span className="font-medium">{actionLabel(entry.action)}</span>
          {showTarget && entry.targetEmail && !self && (
            <>
              {' '}
              <span className="text-fg-2">·</span>{' '}
              {entry.targetUserId ? (
                <NavLink to={`/admin/users/${entry.targetUserId}`} className="text-accent-ink underline-offset-4 hover:underline">
                  {entry.targetEmail}
                </NavLink>
              ) : (
                <span className="text-fg-2">{entry.targetEmail}</span>
              )}
            </>
          )}
        </p>
        {detail && <p className="text-sm text-fg-2">{detail}</p>}
        <p className="text-xs text-fg-3">
          {entry.actorEmail ? (self || !showTarget ? entry.actorEmail : `by ${entry.actorEmail}`) : entry.action.startsWith('admin.') ? 'Command line' : 'Not signed in'}
          {entry.ip && <span className="num"> · {entry.ip}</span>}
        </p>
      </div>
      <time className="shrink-0 text-xs text-fg-3" dateTime={entry.createdAt} title={dateTime(entry.createdAt)}>
        {ago(entry.createdAt)}
      </time>
    </div>
  );
}
