import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ListChecks, Plus, Search, X } from 'lucide-react';
import { currentMonthKey, monthKey, sumMinor } from '@spendwise/shared';
import PageHeader from '../components/PageHeader.jsx';
import { TransactionRow, groupByDay } from '../components/rows.jsx';
import { EmptyState, Money, MonthSwitcher, Segmented, Skeleton } from '../components/ui.jsx';
import { useCategoryMap, useTransactions } from '../hooks/useFinance.js';
import { cx, dayLabel } from '../utils/format.js';

export default function Transactions() {
  const transactions = useTransactions();
  const categories = useCategoryMap();
  const [month, setMonth] = useState(currentMonthKey());
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');

  const { groups, income, expense, searching, count } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = (transactions || []).filter((t) => {
      if (type !== 'all' && t.type !== type) return false;
      if (q) {
        const cat = categories.get(t.categoryId)?.name || '';
        return [t.description, t.note, cat].some((s) => s && s.toLowerCase().includes(q));
      }
      return monthKey(t.date) === month;
    });
    return {
      groups: groupByDay(list),
      income: sumMinor(list.filter((t) => t.type === 'income').map((t) => t.amount)),
      expense: sumMinor(list.filter((t) => t.type === 'expense').map((t) => t.amount)),
      searching: Boolean(q),
      count: list.length,
    };
  }, [transactions, categories, month, type, query]);

  return (
    <div>
      <PageHeader title="Activity" subtitle="Income and expenses" />

      <div className="space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
          <input
            type="search"
            className="input pl-9"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search descriptions, notes and categories"
          />
          {query && (
            <button type="button" className="btn btn-ghost btn-icon absolute top-1/2 right-1 size-9 -translate-y-1/2" onClick={() => setQuery('')} aria-label="Clear search">
              <X className="size-4" strokeWidth={1.5} />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label="Show"
            size="sm"
            className="w-full sm:w-72"
            value={type}
            onChange={setType}
            options={[
              { value: 'all', label: 'All' },
              { value: 'expense', label: 'Expenses' },
              { value: 'income', label: 'Income' },
            ]}
          />
          {!searching && <MonthSwitcher month={month} onChange={setMonth} max={currentMonthKey()} />}
        </div>

        <dl className="card grid grid-cols-3 divide-x divide-line py-4 text-center">
          <div>
            <dt className="text-sm text-fg-2">In</dt>
            <dd>
              <Money value={income} className="text-[15px] text-income" />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-fg-2">Out</dt>
            <dd>
              <Money value={expense} className="text-[15px] text-expense" />
            </dd>
          </div>
          <div>
            <dt className="text-sm text-fg-2">Net</dt>
            <dd>
              <Money value={income - expense} signed className={cx('text-[15px]', income > expense ? 'text-income' : income < expense ? 'text-expense' : undefined)} />
            </dd>
          </div>
        </dl>
        {searching && (
          <p className="text-sm text-fg-3" role="status">
            {count} {count === 1 ? 'match' : 'matches'} across all months
          </p>
        )}
      </div>

      <div className="mt-8">
        {!transactions ? (
          <Skeleton className="h-48" />
        ) : groups.length === 0 ? (
          <EmptyState
            icon={ListChecks}
            title={searching ? 'No matches' : 'Nothing here yet'}
            text={searching ? 'Try a different word' : 'Entries you add for this month show up here'}
            action={
              !searching && (
                <Link to="/add" className="btn btn-primary">
                  <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" /> Add entry
                </Link>
              )
            }
          />
        ) : (
          <div className="space-y-6">
            {groups.map((g) => {
              const net = sumMinor(g.items.map((t) => (t.type === 'income' ? t.amount : -t.amount)));
              return (
                <section key={g.date} aria-label={dayLabel(g.date)}>
                  <div className="mb-2 flex items-center justify-between text-sm text-fg-2">
                    <h2>{dayLabel(g.date)}</h2>
                    <Money value={net} signed className="text-fg-3" />
                  </div>
                  <div className="list">
                    {g.items.map((tx) => (
                      <TransactionRow key={tx.id} tx={tx} category={categories.get(tx.categoryId)} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
