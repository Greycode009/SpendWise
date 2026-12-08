import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Bell, ChevronRight, Minus, Plus, Settings, Wallet, CalendarClock } from 'lucide-react';
import { addDays, categoryBreakdown, computeSummary, currentMonthKey, enrichLoans, todayISO } from '@spendwise/shared';
import PageHeader from '../components/PageHeader.jsx';
import { ShareBar, ShareList } from '../components/ShareBar.jsx';
import { LoanRow, TransactionRow } from '../components/rows.jsx';
import { EmptyState, FitMoney, Money, Section, Skeleton } from '../components/ui.jsx';
import { useCategoryMap, useFinancials } from '../hooks/useFinance.js';
import { useSharing } from '../hooks/useSharing.jsx';
import { bsTodayLabel, cx, monthLabel } from '../utils/format.js';

const QUICK = [
  { type: 'expense', label: 'Expense', icon: Minus },
  { type: 'income', label: 'Income', icon: Plus },
  { type: 'lent', label: 'Lent', icon: ArrowUpRight },
  { type: 'borrowed', label: 'Borrowed', icon: ArrowDownLeft },
];

function SeeAll({ to, children, label }) {
  return (
    <Link to={to} className="-mr-2 flex h-8 items-center gap-1 rounded-lg px-2 text-sm text-fg-2 transition-colors duration-150 ease-out hover:bg-raised hover:text-fg" aria-label={label}>
      {children} <ChevronRight className="size-4" strokeWidth={1.5} aria-hidden="true" />
    </Link>
  );
}

/** The string tied across the cover, with its knot and two loose ends. */
function BahiString() {
  return (
    <div className="bahi-string" aria-hidden="true">
      <svg viewBox="0 0 40 34" className="bahi-knot">
        <path d="M19 12c-1.8 6-5 11-9.5 15M21 12c1.6 6 4.4 11 8.5 15" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
        <circle cx="20" cy="9" r="6.5" fill="currentColor" />
        <circle cx="20" cy="9" r="2.4" fill="var(--color-bahi-deep)" opacity="0.35" />
      </svg>
    </div>
  );
}

/** Money in against money out this month, as two ruled bars on the same scale. */
function MonthLedger({ income, expense, month }) {
  const max = Math.max(income, expense, 1);
  const kept = income > 0 ? (income - expense) / income : null;
  const rows = [
    { label: 'Money in', value: income, bar: 'bg-income' },
    { label: 'Money out', value: expense, bar: 'bg-expense' },
  ];
  return (
    <div className="pt-6">
      <p className="text-sm text-fg-2">{monthLabel(month, 'long').split(' ')[0]} so far</p>
      <dl className="mt-3 space-y-3">
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-[88px_1fr_auto] items-center gap-3">
            <dt className="text-sm text-fg-2">{r.label}</dt>
            <dd className="h-2 overflow-hidden rounded-full bg-raised" aria-hidden="true">
              <div className={cx('h-full origin-left rounded-full transition-transform duration-500 ease-out', r.bar)} style={{ transform: `scaleX(${r.value / max})` }} />
            </dd>
            <dd>
              <Money value={r.value} className="text-[15px]" />
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-fg-3">
        {kept === null
          ? 'No income recorded this month yet'
          : kept >= 0
            ? `You kept ${Math.round(kept * 100)}% of what came in`
            : `You spent ${Math.round(-kept * 100)}% more than came in`}
      </p>
    </div>
  );
}

export default function Dashboard() {
  const data = useFinancials();
  const categories = useCategoryMap();
  const sharing = useSharing();
  const month = currentMonthKey();

  const view = useMemo(() => {
    if (!data) return null;
    const summary = computeSummary({ ...data, shared: sharing.sharedLoans.loans, month });
    const breakdown = categoryBreakdown(data.transactions, { month }).map((r) => ({
      ...r,
      name: categories.get(r.categoryId)?.name ?? 'Uncategorized',
      category: categories.get(r.categoryId),
    }));
    const recent = [...data.transactions]
      .sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || '')))
      .slice(0, 6);
    const today = todayISO();
    const soon = addDays(today, 7);
    const dueSoon = enrichLoans(data.loans, data.repayments)
      .filter((l) => l.outstanding > 0 && l.dueDate && l.dueDate <= soon)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 3);
    const people = new Map(data.people.map((p) => [p.id, p]));
    return { summary, breakdown, recent, dueSoon, people, empty: !data.transactions.length && !data.loans.length };
  }, [data, categories, month, sharing.sharedLoans]);

  return (
    <div>
      <PageHeader
        title={monthLabel(month)}
        subtitle={
          bsTodayLabel()
            ? `${new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${bsTodayLabel()}`
            : new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
        }
        actions={
          <Link to="/settings" className="btn btn-ghost btn-icon lg:hidden" aria-label="Settings">
            <Settings className="size-5" strokeWidth={1.5} />
          </Link>
        }
      />

      {!view ? (
        <div className="space-y-4" aria-busy="true">
          <Skeleton className="h-64" />
          <Skeleton className="h-16" />
        </div>
      ) : (
        <div className="animate-rise space-y-8">
          {sharing.attention > 0 && (
            <Link to="/people" className="card row-link flex items-center gap-3 border-accent/40 px-4 py-3">
              <Bell className="size-[18px] shrink-0 text-accent-ink" strokeWidth={1.5} aria-hidden="true" />
              <span className="min-w-0 flex-1 text-[15px]">
                {[
                  sharing.incoming.length && `${sharing.incoming.length} ${sharing.incoming.length === 1 ? 'payment' : 'payments'} to confirm`,
                  sharing.invites.length && `${sharing.invites.length} ${sharing.invites.length === 1 ? 'invite' : 'invites'} to answer`,
                ]
                  .filter(Boolean)
                  .join(' and ')}
              </span>
              <ChevronRight className="size-4 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
            </Link>
          )}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* The front of a bahi-khata: cloth cover in the brand colour, then the string, then the page */}
            <section className="bahi lg:col-span-2" aria-label="Balance">
              <div className="bahi-cover bahi-cloth">
                <p className="flex items-center gap-2 text-sm opacity-80">
                  <Wallet className="size-4" strokeWidth={1.5} aria-hidden="true" /> Balance
                </p>
                <p className="mt-2" data-testid="balance">
                  <FitMoney value={view.summary.balance} max={56} className="font-display font-medium tracking-[-0.02em]" />
                </p>
                <p className="mt-3 flex flex-wrap gap-x-2 text-sm">
                  <span className="opacity-80">Net worth with money owed</span> <Money value={view.summary.netWorth} />
                </p>
              </div>
              <BahiString />
              <div className="px-6 pb-6">
                {sharing.sharedLoans.missing.length > 0 && (
                  <p className="pt-4 text-sm text-fg-3">
                    Loans shared in {sharing.sharedLoans.missing.join(', ')} are left out until today's rate loads. Go online to update it.
                  </p>
                )}
                <MonthLedger income={view.summary.periodIncome} expense={view.summary.periodExpense} month={month} />
              </div>
            </section>

            <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
              <Link to="/people" className="card row-link flex flex-col justify-between p-5">
                <p className="flex items-center gap-2 text-sm text-fg-2">
                  <ArrowUpRight className="size-4 text-lent" strokeWidth={1.5} aria-hidden="true" /> Owed to you
                </p>
                <span className="mt-3 block">
                  <FitMoney value={view.summary.owedToMe} max={28} className="text-lent" />
                </span>
              </Link>
              <Link to="/people" className="card row-link flex flex-col justify-between p-5">
                <p className="flex items-center gap-2 text-sm text-fg-2">
                  <ArrowDownLeft className="size-4 text-borrowed" strokeWidth={1.5} aria-hidden="true" /> You owe
                </p>
                <span className="mt-3 block">
                  <FitMoney value={view.summary.iOwe} max={28} className="text-borrowed" />
                </span>
              </Link>
            </div>
          </div>

          <nav className="grid grid-cols-4 gap-2" aria-label="Add">
            {QUICK.map(({ type, label, icon: Icon }) => (
              <Link
                key={type}
                to={`/add?type=${type}`}
                className="card row-link flex h-20 flex-col items-center justify-center gap-2 text-sm text-fg-2 transition-transform active:scale-[0.98]"
                aria-label={`Add ${label.toLowerCase()}`}
              >
                <Icon className="size-5" strokeWidth={1.5} aria-hidden="true" />
                {label}
              </Link>
            ))}
          </nav>

          {view.empty ? (
            <EmptyState
              icon={Wallet}
              title="Add your first entry"
              text="Record what you spend and earn, and money you lend or borrow. Works without internet."
              action={
                <Link to="/add" className="btn btn-primary">
                  <Plus className="size-4" strokeWidth={1.75} aria-hidden="true" /> Add entry
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <Section title={`Spending in ${monthLabel(month, 'long').split(' ')[0]}`} action={<SeeAll to="/analytics">Insights</SeeAll>}>
                <div className="card p-5">
                  {view.breakdown.length === 0 ? (
                    <p className="text-sm text-fg-2">No spending yet this month</p>
                  ) : (
                    <>
                      <div className="mb-1 flex items-baseline justify-between">
                        <span className="text-sm text-fg-2">Spent</span>
                        <Money value={view.summary.periodExpense} className="text-lg text-expense" />
                      </div>
                      <div className="mb-5">
                        <ShareBar rows={view.breakdown} />
                      </div>
                      <ShareList rows={view.breakdown} limit={4} />
                    </>
                  )}
                </div>
              </Section>

              <Section title="Recent activity" action={<SeeAll to="/transactions">See all</SeeAll>}>
                <div className="list">
                  {view.recent.length === 0 && <p className="p-4 text-sm text-fg-2">No income or expenses yet</p>}
                  {view.recent.map((tx) => (
                    <TransactionRow key={tx.id} tx={tx} category={categories.get(tx.categoryId)} showDate />
                  ))}
                </div>
              </Section>

              {view.dueSoon.length > 0 && (
                <Section title="Due soon" className="lg:col-span-2">
                  <div className="list">
                    {view.dueSoon.map((loan) => (
                      <LoanRow key={loan.id} loan={loan} person={view.people.get(loan.personId)} />
                    ))}
                  </div>
                  <p className="mt-2 flex items-center gap-2 text-sm text-fg-3">
                    <CalendarClock className="size-4" strokeWidth={1.5} aria-hidden="true" /> Overdue or due within 7 days
                  </p>
                </Section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
