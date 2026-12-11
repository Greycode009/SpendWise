import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowDownRight, ArrowUpRight, Download, Lightbulb, Printer } from 'lucide-react';
import { Section, Segmented } from '../../components/ui.jsx';
import { adminApi } from '../../services/admin.js';
import { cx } from '../../utils/format.js';
import { AdminHeader, DayBars, Legend, LoadState, RefreshButton, useAdminQuery } from './ui.jsx';
import { downloadReport } from './report.js';

const PERIODS = [
  { value: 30, label: '30 days' },
  { value: 90, label: '90 days' },
  { value: 365, label: '12 months' },
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
const TICK = { fontSize: 11, fill: 'var(--sw-fg-3)', fontFamily: 'var(--font-mono)' };

const n = (v) => (v ?? 0).toLocaleString();
const share = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);
const hourLabel = (h) => (h === 0 ? '12 am' : h < 12 ? `${h} am` : h === 12 ? '12 pm' : `${h - 12} pm`);
const bucketLabel = (b) => new Date(`${b}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });

function change(now, prev) {
  if (!prev) return now ? null : 0;
  return Math.round(((now - prev) / prev) * 100);
}

/** Plain-language findings worked out from the figures. */
export function highlights(d) {
  const out = [];
  const period = PERIODS.find((p) => p.value === d.days)?.label ?? `${d.days} days`;
  const s = d.totals.signups;
  const c = change(s.now, s.prev);
  if (s.now === 0) out.push(`Nobody signed up in the last ${period}.`);
  else if (c === null) out.push(`${n(s.now)} new ${s.now === 1 ? 'user' : 'users'} in the last ${period}, the first sign-ups after a quiet period.`);
  else out.push(`${n(s.now)} new ${s.now === 1 ? 'user' : 'users'} in the last ${period}, ${c >= 0 ? `up ${c}%` : `down ${-c}%`} on the ${period} before.`);

  if (d.funnel.signedUp) {
    out.push(`${share(d.funnel.firstWeek, d.funnel.signedUp)}% of them added an entry in their first week; ${share(d.funnel.signedUp - d.funnel.firstEntry, d.funnel.signedUp)}% have not added any yet.`);
  }

  let peak = { v: 0 };
  d.habits.heatmap.forEach((row, dow) => row.forEach((v, hour) => v > peak.v && (peak = { v, dow, hour })));
  if (peak.v) out.push(`Entries are logged most on ${DAY_NAMES[peak.dow]} around ${hourLabel(peak.hour)} (${d.timeZone.replace(/_/g, ' ')} time).`);

  const methods = d.habits.paymentMethods.filter((m) => m.key !== 'none');
  const methodTotal = d.habits.paymentMethods.reduce((a, m) => a + m.count, 0);
  if (methods[0]) out.push(`${methods[0].label} is the most used payment method, on ${share(methods[0].count, methodTotal)}% of entries.`);

  const loans = d.adoption.features.find((f) => f.key === 'loans');
  const shared = d.adoption.features.find((f) => f.key === 'shared');
  if (d.adoption.total) out.push(`${loans.share}% of users track loans and ${shared.share}% share a ledger with someone.`);

  if (d.engagement.mau) out.push(`Stickiness is ${d.engagement.stickiness}%: that share of this month's active users also opened SpendWise today.`);
  if (d.loans.overdue) out.push(`${n(d.loans.overdue)} ${d.loans.overdue === 1 ? 'loan is' : 'loans are'} past the due date and not fully repaid.`);
  return out;
}

function Kpi({ label, now, prev, hint }) {
  const c = change(now, prev);
  return (
    <div className="card min-w-0 p-4 print:break-inside-avoid">
      <p className="truncate text-sm text-fg-2">{label}</p>
      <p className="num mt-1 text-2xl font-medium">{n(now)}</p>
      <p className="mt-1 flex items-center gap-1 truncate text-xs text-fg-3">
        {c === null ? (
          'None in the period before'
        ) : c === 0 ? (
          'Same as the period before'
        ) : (
          <>
            <span className={cx('inline-flex items-center font-medium', c > 0 ? 'text-income' : 'text-danger')}>
              {c > 0 ? <ArrowUpRight className="size-3.5" strokeWidth={2} aria-hidden="true" /> : <ArrowDownRight className="size-3.5" strokeWidth={2} aria-hidden="true" />}
              {Math.abs(c)}%
            </span>
            <span>vs {n(prev)} before</span>
          </>
        )}
      </p>
      {hint && <p className="mt-1 truncate text-xs text-fg-3">{hint}</p>}
    </div>
  );
}

/** A labelled horizontal bar: one row of a ranking or a funnel. */
function BarRow({ label, value, of, suffix, tone = 'accent' }) {
  const pct = of ? Math.min(100, (value / of) * 100) : 0;
  return (
    <div className="px-4 py-2.5">
      <div className="flex items-baseline justify-between gap-4 text-sm">
        <span className="min-w-0 truncate">{label}</span>
        <span className="num shrink-0 text-fg-2">
          {n(value)}
          {suffix && <span className="text-fg-3"> {suffix}</span>}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
        <div className={cx('h-full rounded-full', tone === 'muted' ? 'bg-fg-3' : tone === 'expense' ? 'bg-expense' : tone === 'income' ? 'bg-income' : 'bg-accent')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function UsersOverTime({ data, unit }) {
  return (
    <figure>
      <figcaption className="sr-only">
        Total users grew from {n(data[0]?.totalUsers)} to {n(data.at(-1)?.totalUsers)}
      </figcaption>
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={200}>
          <AreaChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} accessibilityLayer={false}>
            <defs>
              <linearGradient id="usersFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--sw-accent)" stopOpacity={0.25} />
                <stop offset="100%" stopColor="var(--sw-accent)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--sw-line)" />
            <XAxis dataKey="bucket" tickLine={false} axisLine={false} tick={TICK} tickFormatter={(b) => bucketLabel(b, unit)} minTickGap={28} />
            <YAxis tickLine={false} axisLine={false} tick={TICK} allowDecimals={false} width={40} />
            <Tooltip
              cursor={{ stroke: 'var(--sw-line-strong)' }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-[0_8px_24px_rgb(0_0_0/0.08)]">
                    <p className="mb-1 font-medium">{unit === 'week' ? `Week of ${bucketLabel(label, unit)}` : bucketLabel(label, unit)}</p>
                    <p className="text-fg-2">
                      Users <span className="num text-fg">{n(payload[0].value)}</span>
                    </p>
                  </div>
                ) : null
              }
            />
            <Area type="monotone" dataKey="totalUsers" stroke="var(--sw-accent)" strokeWidth={2} fill="url(#usersFill)" isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** When entries are logged: a weekday × hour grid, darker = more. */
function Heatmap({ grid, timeZone }) {
  const max = Math.max(1, ...grid.flat());
  const total = grid.flat().reduce((a, b) => a + b, 0);
  return (
    <div className="card overflow-x-auto p-4">
      <table className="w-full min-w-[560px] border-separate border-spacing-[3px] text-xs">
        <caption className="sr-only">Entries by weekday and hour, {timeZone} time</caption>
        <thead>
          <tr>
            <th scope="col" className="w-10" />
            {Array.from({ length: 24 }, (_, h) => (
              <th key={h} scope="col" className="num font-normal text-fg-3">
                {h % 3 === 0 ? (h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`) : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((row, d) => (
            <tr key={DAYS[d]}>
              <th scope="row" className="pr-1 text-left font-normal text-fg-2">
                {DAYS[d]}
              </th>
              {row.map((v, h) => (
                <td
                  key={h}
                  title={`${DAYS[d]} ${hourLabel(h)}: ${v} ${v === 1 ? 'entry' : 'entries'}`}
                  className="h-5 rounded-[3px] bg-raised"
                  style={v ? { backgroundColor: `color-mix(in oklab, var(--sw-accent) ${Math.round(15 + (v / max) * 85)}%, var(--sw-raised))` } : undefined}
                >
                  <span className="sr-only">{v}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-fg-3">
        {n(total)} entries, by when they were added ({timeZone.replace(/_/g, ' ')} time)
      </p>
    </div>
  );
}

function Retention({ cohorts }) {
  const label = (w) => new Date(`${w}T00:00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <div className="card overflow-x-auto p-4">
      <table className="w-full min-w-[560px] border-separate border-spacing-[3px] text-xs">
        <caption className="sr-only">Share of each weekly sign-up group that added something in later weeks</caption>
        <thead>
          <tr className="text-fg-3">
            <th scope="col" className="text-left font-normal">Joined week of</th>
            <th scope="col" className="text-right font-normal">Users</th>
            {cohorts[0].weeks.map((_, k) => (
              <th key={k} scope="col" className="num font-normal">
                {k === 0 ? 'Week 0' : `+${k}`}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cohorts.map((c) => (
            <tr key={c.week}>
              <th scope="row" className="pr-2 text-left font-normal whitespace-nowrap text-fg-2">
                {label(c.week)}
              </th>
              <td className="num pr-2 text-right">{c.size}</td>
              {c.weeks.map((v, k) => {
                if (v === null) return <td key={k} />;
                const p = share(v, c.size);
                return (
                  <td
                    key={k}
                    className={cx('num h-7 min-w-11 rounded-[3px] text-center', c.size ? (p >= 50 ? 'text-accent-fg' : 'text-fg') : 'text-fg-3')}
                    style={c.size ? { backgroundColor: `color-mix(in oklab, var(--sw-accent) ${Math.max(6, p)}%, var(--sw-raised))` } : { backgroundColor: 'var(--sw-raised)' }}
                    title={c.size ? `${v} of ${c.size}` : 'Nobody joined that week'}
                  >
                    {c.size ? `${p}%` : '–'}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-fg-3">Share of each week's new users who added an entry, loan or repayment in each week after joining</p>
    </div>
  );
}

/** Print on paper colours: switch a dark theme to light just for printing. */
function usePrintInLight() {
  useEffect(() => {
    const root = document.documentElement;
    let wasDark = false;
    const before = () => {
      wasDark = root.classList.contains('dark');
      root.classList.remove('dark');
    };
    const after = () => wasDark && root.classList.add('dark');
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);
}

export default function AdminInsights() {
  usePrintInLight();
  const [params, setParams] = useSearchParams();
  const days = [30, 90, 365].includes(Number(params.get('days'))) ? Number(params.get('days')) : 30;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const query = useAdminQuery(() => adminApi.insights({ days, tz }), [days, tz]);

  return (
    <div className="mx-auto max-w-5xl print:[print-color-adjust:exact]">
      <AdminHeader
        title="Insights"
        subtitle="How people use SpendWise. Counts across all users, never anyone's amounts"
        actions={
          <div className="flex items-center gap-1 print:hidden">
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => query.data && downloadReport(query.data, highlights(query.data))} disabled={!query.data} aria-label="Download report as CSV" title="Download CSV">
              <Download className="size-[18px]" strokeWidth={1.5} />
            </button>
            <button type="button" className="btn btn-ghost btn-icon" onClick={() => window.print()} disabled={!query.data} aria-label="Print or save as PDF" title="Print or save as PDF">
              <Printer className="size-[18px]" strokeWidth={1.5} />
            </button>
            <RefreshButton query={query} />
          </div>
        }
      />
      <Segmented
        className="mb-6 max-w-sm print:hidden"
        size="sm"
        label="Period"
        value={days}
        onChange={(v) => setParams(v === 30 ? {} : { days: String(v) }, { replace: true })}
        options={PERIODS}
      />
      <LoadState query={query}>
        {(d) => {
          const types = d.habits.types;
          const entryTotal = (types.expense ?? 0) + (types.income ?? 0);
          const methodTotal = d.habits.paymentMethods.reduce((a, m) => a + m.count, 0);
          const catMax = d.habits.categories[0]?.count ?? 0;
          const seriesLabelled = d.series.map((s) => ({ ...s, day: s.bucket }));
          return (
            <div className="space-y-8">
              <p className="hidden text-sm text-fg-2 print:block">
                SpendWise report · last {PERIODS.find((p) => p.value === d.days)?.label} · generated {new Date(d.generatedAt).toLocaleString()}
              </p>

              <Section title="Highlights" className="print:break-inside-avoid">
                <div className="card p-5">
                  <ul className="space-y-2.5">
                    {highlights(d).map((h) => (
                      <li key={h} className="flex gap-3 text-[15px]">
                        <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </Section>

              <Section title={`Last ${PERIODS.find((p) => p.value === d.days)?.label} compared with the ${PERIODS.find((p) => p.value === d.days)?.label} before`}>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <Kpi label="New users" now={d.totals.signups.now} prev={d.totals.signups.prev} />
                  <Kpi label="Users who added something" now={d.totals.activeUsers.now} prev={d.totals.activeUsers.prev} />
                  <Kpi label="Entries added" now={d.totals.entries.now} prev={d.totals.entries.prev} />
                  <Kpi label="Loans added" now={d.totals.loans.now} prev={d.totals.loans.prev} />
                </div>
              </Section>

              <div className="grid gap-8 lg:grid-cols-2">
                <Section title="Users over time" className="print:break-inside-avoid">
                  <div className="card p-4">
                    <UsersOverTime data={d.series} unit={d.unit} />
                  </div>
                </Section>
                <Section title={d.unit === 'week' ? 'Entries added per week' : 'Entries added per day'} className="print:break-inside-avoid">
                  <div className="card p-4">
                    <DayBars data={seriesLabelled} series={[{ key: 'entries', name: 'Entries', color: 'var(--sw-accent)' }]} height={200} />
                  </div>
                </Section>
              </div>

              <Section title="Engagement right now" className="print:break-inside-avoid">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {[
                    ['Active today', d.engagement.dau, `${share(d.engagement.dau, d.totals.users)}% of users`],
                    ['Active this week', d.engagement.wau, `${share(d.engagement.wau, d.totals.users)}% of users`],
                    ['Active this month', d.engagement.mau, `${share(d.engagement.mau, d.totals.users)}% of users`],
                    ['Stickiness', `${d.engagement.stickiness}%`, 'Today ÷ this month'],
                  ].map(([label, value, hint]) => (
                    <div key={label} className="card p-4">
                      <p className="text-sm text-fg-2">{label}</p>
                      <p className="num mt-1 text-2xl font-medium">{typeof value === 'number' ? n(value) : value}</p>
                      <p className="mt-1 text-xs text-fg-3">{hint}</p>
                    </div>
                  ))}
                </div>
              </Section>

              <div className="grid gap-8 lg:grid-cols-2">
                <Section title="New users getting started" className="print:break-inside-avoid">
                  {d.funnel.signedUp === 0 ? (
                    <p className="card p-4 text-sm text-fg-2">Nobody signed up in this period</p>
                  ) : (
                    <div className="list py-1">
                      <BarRow label="Signed up" value={d.funnel.signedUp} of={d.funnel.signedUp} suffix="· 100%" />
                      <BarRow label="Added a first entry" value={d.funnel.firstEntry} of={d.funnel.signedUp} suffix={`· ${share(d.funnel.firstEntry, d.funnel.signedUp)}%`} />
                      <BarRow label="…within their first week" value={d.funnel.firstWeek} of={d.funnel.signedUp} suffix={`· ${share(d.funnel.firstWeek, d.funnel.signedUp)}%`} />
                      <BarRow label="Added 10 or more entries" value={d.funnel.tenEntries} of={d.funnel.signedUp} suffix={`· ${share(d.funnel.tenEntries, d.funnel.signedUp)}%`} />
                      <BarRow label="Still active this week" value={d.funnel.activeThisWeek} of={d.funnel.signedUp} suffix={`· ${share(d.funnel.activeThisWeek, d.funnel.signedUp)}%`} />
                    </div>
                  )}
                </Section>
                <Section title="Features people use" className="print:break-inside-avoid">
                  <div className="list py-1">
                    {d.adoption.features.map((f) => (
                      <BarRow key={f.key} label={f.label} value={f.users} of={d.adoption.total} suffix={`· ${f.share}%`} />
                    ))}
                  </div>
                  <p className="mt-2 text-xs text-fg-3">
                    Of {n(d.adoption.total)} users. A user with entries has {d.depth.median} on a typical account (median), {d.depth.mean} on average
                  </p>
                </Section>
              </div>

              <Section title="Do new users come back?" className="print:break-inside-avoid">
                <Retention cohorts={d.cohorts} />
              </Section>

              <Section title="When people add entries" className="print:break-inside-avoid">
                <Heatmap grid={d.habits.heatmap} timeZone={d.timeZone} />
              </Section>

              <div className="grid gap-8 lg:grid-cols-2">
                <Section title="Most used categories" className="print:break-inside-avoid">
                  {d.habits.categories.length === 0 ? (
                    <p className="card p-4 text-sm text-fg-2">No entries in this period</p>
                  ) : (
                    <div className="list py-1">
                      {d.habits.categories.map((c) => (
                        <BarRow key={`${c.type}:${c.name}`} label={`${c.name}${c.type === 'income' ? ' (income)' : ''}`} value={c.count} of={catMax} tone={c.type === 'income' ? 'income' : 'expense'} />
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-xs text-fg-3">By number of entries. Categories people made themselves are grouped together</p>
                </Section>
                <div className="space-y-8">
                  <Section title="Spending vs income entries" className="print:break-inside-avoid">
                    <div className="card p-4">
                      <div className="flex h-2.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                        <div className="bg-expense" style={{ width: `${share(types.expense ?? 0, entryTotal)}%` }} />
                        <div className="bg-income" style={{ width: `${share(types.income ?? 0, entryTotal)}%` }} />
                      </div>
                      <Legend
                        series={[
                          { key: 'e', name: `Spending ${n(types.expense)} (${share(types.expense ?? 0, entryTotal)}%)`, color: 'var(--sw-expense)' },
                          { key: 'i', name: `Income ${n(types.income)} (${share(types.income ?? 0, entryTotal)}%)`, color: 'var(--sw-income)' },
                        ]}
                      />
                    </div>
                  </Section>
                  <Section title="Payment methods" className="print:break-inside-avoid">
                    {methodTotal === 0 ? (
                      <p className="card p-4 text-sm text-fg-2">No entries in this period</p>
                    ) : (
                      <div className="list py-1">
                        {d.habits.paymentMethods.map((m) => (
                          <BarRow key={m.key} label={m.label} value={m.count} of={methodTotal} suffix={`· ${share(m.count, methodTotal)}%`} tone={m.key === 'none' ? 'muted' : 'accent'} />
                        ))}
                      </div>
                    )}
                  </Section>
                </div>
              </div>

              <Section title="Loans in every ledger" className="print:break-inside-avoid">
                <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                  {[
                    ['Loans', d.loans.total, `${n(d.loans.lent)} lent · ${n(d.loans.borrowed)} borrowed`],
                    ['Open', d.loans.open, 'Not due yet or no due date'],
                    ['Overdue', d.loans.overdue, 'Past due, not fully repaid'],
                    ['Settled', d.loans.settled, 'Fully repaid'],
                    ['Settled share', `${share(d.loans.settled, d.loans.total)}%`, 'Of all loans'],
                  ].map(([label, value, hint]) => (
                    <div key={label} className="card p-4">
                      <p className="text-sm text-fg-2">{label}</p>
                      <p className={cx('num mt-1 text-2xl font-medium', label === 'Overdue' && d.loans.overdue ? 'text-danger' : '')}>{typeof value === 'number' ? n(value) : value}</p>
                      <p className="mt-1 truncate text-xs text-fg-3">{hint}</p>
                    </div>
                  ))}
                </div>
              </Section>

              <p className="text-center text-xs text-fg-3">
                Generated {new Date(d.generatedAt).toLocaleString()} · times shown in {d.timeZone.replace(/_/g, ' ')} · admin accounts are not counted
              </p>
            </div>
          );
        }}
      </LoadState>
    </div>
  );
}
