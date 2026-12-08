import { useCurrency } from '../hooks/useSession.js';
import { formatMoney } from '@spendwise/shared';
import { CategoryIcon, Money } from './ui.jsx';

/* One colour per chart: red for spending, green for income. The biggest share is at full
 * strength and the rest step down, so ranks read at a glance without a rainbow. */
const STEPS = [100, 65, 48, 36, 28, 22, 18];
export function shareColor(i, tone = 'expense') {
  const base = tone === 'income' ? 'var(--sw-income)' : 'var(--sw-expense)';
  return i === 0 ? base : `color-mix(in srgb, ${base} ${STEPS[i] ?? 15}%, transparent)`;
}

/**
 * Category shares as one stacked bar and a ranked list with thin bars underneath.
 * Row i of the list uses the same colour as segment i of the bar.
 * rows (biggest first): [{ categoryId, total, share, name, category }]
 */
export function ShareBar({ rows, label = 'Spending by category', tone = 'expense' }) {
  const currency = useCurrency();
  const description = rows.map((r) => `${r.name} ${Math.round(r.share * 100)}% (${formatMoney(r.total, currency)})`).join(', ');
  return (
    <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${label}: ${description || 'nothing yet'}`}>
      {rows.map((r, i) => (
        <span key={r.categoryId ?? 'none'} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flexGrow: r.total, flexBasis: 0, backgroundColor: shareColor(i, tone) }} />
      ))}
    </div>
  );
}

export function ShareList({ rows, limit, tone = 'expense' }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <ul className="space-y-3">
      {shown.map((r, i) => (
        <li key={r.categoryId ?? 'none'} className="flex items-center gap-3">
          <CategoryIcon category={r.category} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate">{r.name}</span>
              <span className="flex items-baseline gap-3">
                <span className="num text-xs text-fg-3">{Math.round(r.share * 100)}%</span>
                <Money value={r.total} className={tone === 'income' ? 'text-income' : 'text-expense'} />
              </span>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-raised" aria-hidden="true">
              <div className="h-full origin-left rounded-full" style={{ transform: `scaleX(${r.total / max})`, backgroundColor: shareColor(i, tone) }} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
