import { useCurrency } from '../hooks/useSession.js';
import { formatMoney } from '@spendwise/shared';
import { CategoryIcon, Money } from './ui.jsx';

/**
 * Category shares as one stacked bar (each colour is a category) and a ranked
 * list with thin bars underneath. Lightweight, no chart library.
 * rows: [{ categoryId, total, share, color, name, category }]
 */
export function ShareBar({ rows, label = 'Spending by category' }) {
  const currency = useCurrency();
  const description = rows.map((r) => `${r.name} ${Math.round(r.share * 100)}% (${formatMoney(r.total, currency)})`).join(', ');
  return (
    <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-raised" role="img" aria-label={`${label}: ${description || 'nothing yet'}`}>
      {rows.map((r) => (
        <span key={r.categoryId ?? 'none'} className="h-full first:rounded-l-full last:rounded-r-full" style={{ flexGrow: r.total, flexBasis: 0, backgroundColor: r.color }} />
      ))}
    </div>
  );
}

export function ShareList({ rows, limit, tone = 'expense' }) {
  const shown = limit ? rows.slice(0, limit) : rows;
  const max = Math.max(1, ...rows.map((r) => r.total));
  return (
    <ul className="space-y-3">
      {shown.map((r) => (
        <li key={r.categoryId ?? 'none'} className="flex items-center gap-3">
          <CategoryIcon category={r.category} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate">{r.name}</span>
              <span className="flex items-baseline gap-3">
                <span className="num text-xs text-fg-3">{Math.round(r.share * 100)}%</span>
                <Money value={r.total} className={tone === 'income' ? 'text-income' : 'text-fg'} />
              </span>
            </div>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-raised" aria-hidden="true">
              <div className="h-full origin-left rounded-full" style={{ transform: `scaleX(${r.total / max})`, backgroundColor: r.color || 'var(--sw-fg-3)' }} />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
