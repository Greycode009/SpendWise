import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatMoney, fromMinor } from '@spendwise/shared';
import { useCurrency } from '../hooks/useSession.js';
import { monthLabel } from '../utils/format.js';

const AXIS_TICK = { fontSize: 11, fill: 'var(--sw-fg-3)', fontFamily: 'var(--font-mono)' };

function MoneyTooltip({ active, payload, label, labelPrefix = '' }) {
  const currency = useCurrency();
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-[0_8px_24px_rgb(0_0_0/0.08)]">
      <p className="mb-1 font-medium">{label && /^\d{4}-\d{2}$/.test(label) ? monthLabel(label) : `${labelPrefix}${label}`}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-fg-2">
          <span className="size-2 rounded-full" style={{ backgroundColor: p.payload?.fill || p.color }} aria-hidden="true" />
          {p.name} <span className="num text-fg">{formatMoney(Math.round(p.value * 100), currency)}</span>
        </p>
      ))}
    </div>
  );
}

/** Income vs expense per month. Income in green, spending in ink, the selected month at full strength. */
export function MonthlyBars({ rows, height = 280, highlight }) {
  const currency = useCurrency();
  const data = rows.map((r) => ({ month: r.month, income: fromMinor(r.income), expense: fromMinor(r.expense) }));
  const summary = rows.map((r) => `${monthLabel(r.month)}: income ${formatMoney(r.income, currency)}, spent ${formatMoney(r.expense, currency)}`).join('; ');
  return (
    <figure>
      <figcaption className="sr-only">{summary}</figcaption>
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }} barGap={4} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--sw-line)" />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tick={AXIS_TICK} tickFormatter={(m) => monthLabel(m, 'short').split(' ')[0]} />
            <YAxis
              tickLine={false}
              axisLine={false}
              width={56}
              tick={AXIS_TICK}
              tickFormatter={(v) => formatMoney(Math.round(v * 100), currency, { compact: true })}
            />
            <Tooltip content={<MoneyTooltip />} cursor={{ fill: 'var(--sw-line)' }} />
            <Bar dataKey="income" name="Income" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.month} fill="var(--sw-income)" fillOpacity={!highlight || d.month === highlight ? 1 : 0.35} />
              ))}
            </Bar>
            <Bar dataKey="expense" name="Spent" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.month} fill="var(--sw-fg)" fillOpacity={!highlight || d.month === highlight ? 0.85 : 0.25} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** Daily spending in a month; the biggest day is marked. rows: dailyExpenses() output */
export function DailyBars({ rows, height = 140 }) {
  const currency = useCurrency();
  const data = rows.map((r) => ({ day: Number(r.date.slice(8)), expense: fromMinor(r.expense), date: r.date }));
  const peak = data.reduce((best, d) => (d.expense > (best?.expense ?? 0) ? d : best), null);
  return (
    <figure>
      <figcaption className="sr-only">
        {peak ? `Biggest spending day was day ${peak.day}, ${formatMoney(Math.round(peak.expense * 100), currency)}` : 'No spending this month'}
      </figcaption>
      <div aria-hidden="true">
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} accessibilityLayer={false}>
            <XAxis dataKey="day" tickLine={false} axisLine={false} interval={4} tick={AXIS_TICK} />
            <Tooltip content={<MoneyTooltip labelPrefix="Day " />} cursor={{ fill: 'var(--sw-line)' }} />
            <Bar dataKey="expense" name="Spent" radius={[2, 2, 0, 0]} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.day} fill={d === peak ? 'var(--sw-accent)' : 'var(--sw-fg-3)'} fillOpacity={d === peak ? 1 : 0.4} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
