import { useMemo, useState } from 'react';
import { ChartColumn, Download, Printer, TrendingDown, TrendingUp } from 'lucide-react';
import { PAYMENT_METHOD_LABELS, categoryBreakdown, computeSummary, currentMonthKey, dailyExpenses, formatMoney, monthlyTotals, shiftMonth } from '@spendwise/shared';
import PageHeader from '../components/PageHeader.jsx';
import { DailyBars, MonthlyBars } from '../components/charts.jsx';
import { ShareBar, ShareList } from '../components/ShareBar.jsx';
import { EmptyState, FitMoney, MonthSwitcher, Section, Skeleton } from '../components/ui.jsx';
import { useCategoryMap, useFinancials } from '../hooks/useFinance.js';
import { useCurrency } from '../hooks/useSession.js';
import { usePrintInLight } from '../hooks/usePrintInLight.js';
import { cx, formatDate, monthLabel } from '../utils/format.js';
import { downloadMonthReport, monthEntries } from '../utils/monthReport.js';

function Kpi({ label, children, hint }) {
  return (
    <div className="card p-5">
      <dt className="text-sm text-fg-2">{label}</dt>
      <dd className="mt-2 text-2xl leading-tight">{children}</dd>
      {hint && <dd className="mt-1 text-sm text-fg-3">{hint}</dd>}
    </div>
  );
}

/** The month's entries, on paper only: the printed report lists everything. */
function PrintedEntries({ entries, categories, currency }) {
  if (!entries.length) return null;
  return (
    <section className="hidden break-before-page print:block">
      <h2 className="mb-3 text-lg font-medium">Entries</h2>
      <table className="w-full text-left text-sm">
        <thead className="border-b border-line text-fg-2">
          <tr>
            <th scope="col" className="py-2 pr-3 font-normal">Date</th>
            <th scope="col" className="py-2 pr-3 font-normal">Category</th>
            <th scope="col" className="py-2 pr-3 font-normal">Description</th>
            <th scope="col" className="py-2 pr-3 font-normal">Paid by</th>
            <th scope="col" className="py-2 text-right font-normal">Amount</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((t) => (
            <tr key={t.id} className="break-inside-avoid border-b border-line">
              <td className="num py-1.5 pr-3 whitespace-nowrap">{formatDate(t.date, { day: 'numeric', month: 'short' })}</td>
              <td className="py-1.5 pr-3">{categories.get(t.categoryId)?.name ?? 'Uncategorized'}</td>
              <td className="py-1.5 pr-3">{t.description}</td>
              <td className="py-1.5 pr-3">{t.paymentMethod ? PAYMENT_METHOD_LABELS[t.paymentMethod] : ''}</td>
              <td className={cx('num py-1.5 text-right whitespace-nowrap', t.type === 'income' ? 'text-income' : 'text-expense')}>
                {t.type === 'income' ? '+' : '−'}
                {formatMoney(t.amount, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export default function Analytics() {
  usePrintInLight();
  const currency = useCurrency();
  const data = useFinancials();
  const categories = useCategoryMap();
  const [month, setMonth] = useState(currentMonthKey());

  const view = useMemo(() => {
    if (!data) return null;
    const summary = computeSummary({ ...data, month });
    const prev = computeSummary({ ...data, month: shiftMonth(month, -1) });
    const decorate = (rows) =>
      rows.map((r) => ({
        ...r,
        category: categories.get(r.categoryId),
        name: categories.get(r.categoryId)?.name ?? 'Uncategorized',
      }));
    return {
      summary,
      prevExpense: prev.periodExpense,
      expenses: decorate(categoryBreakdown(data.transactions, { type: 'expense', month })),
      incomes: decorate(categoryBreakdown(data.transactions, { type: 'income', month })),
      monthly: monthlyTotals(data.transactions, { months: 6, endMonth: month }),
      daily: dailyExpenses(data.transactions, month),
      hasAny: data.transactions.length > 0,
    };
  }, [data, categories, month]);

  if (!view) return <Skeleton className="h-96" />;
  const { summary } = view;
  const change = view.prevExpense > 0 ? (summary.periodExpense - view.prevExpense) / view.prevExpense : null;
  const prevName = monthLabel(shiftMonth(month, -1), 'long').split(' ')[0];
  const entries = monthEntries(data.transactions, month);
  const reportActions = (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className="btn btn-ghost btn-icon"
        onClick={() => downloadMonthReport({ month, currency, view, transactions: data.transactions, categories })}
        disabled={!view.hasAny}
        aria-label={`Download ${monthLabel(month, 'long')} report as CSV`}
        title="Download CSV"
      >
        <Download className="size-[18px]" strokeWidth={1.5} />
      </button>
      <button type="button" className="btn btn-ghost btn-icon" onClick={() => window.print()} disabled={!view.hasAny} aria-label={`Print ${monthLabel(month, 'long')} report or save as PDF`} title="Print or save as PDF">
        <Printer className="size-[18px]" strokeWidth={1.5} />
      </button>
    </div>
  );

  return (
    <div className="print:[print-color-adjust:exact]">
      <PageHeader
        title="Insights"
        subtitle="Where your money goes"
        className="print:hidden"
        actions={
          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <MonthSwitcher month={month} onChange={setMonth} max={currentMonthKey()} />
            </div>
            {reportActions}
          </div>
        }
      />
      <div className="mb-6 hidden print:block">
        <p className="text-sm text-fg-2">SpendWise monthly report</p>
        <h1 className="text-2xl font-medium">{monthLabel(month, 'long')}</h1>
        <p className="text-sm text-fg-3">
          {entries.length} {entries.length === 1 ? 'entry' : 'entries'} · amounts in {currency} · printed {new Date().toLocaleDateString()}
        </p>
      </div>
      <div className="mb-6 flex justify-center sm:hidden print:hidden">
        <MonthSwitcher month={month} onChange={setMonth} max={currentMonthKey()} />
      </div>

      {!view.hasAny ? (
        <EmptyState icon={ChartColumn} title="No data yet" text="Add a few expenses and income entries to see where your money goes" />
      ) : (
        <div className="space-y-8">
          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi label="Income">
              <FitMoney value={summary.periodIncome} max={24} className="text-income" />
            </Kpi>
            <Kpi
              label="Spent"
              hint={
                change === null ? (
                  `Nothing spent in ${prevName}`
                ) : (
                  <span className="inline-flex items-center gap-1">
                    {change > 0 ? <TrendingUp className="size-4 text-danger" strokeWidth={1.5} aria-hidden="true" /> : <TrendingDown className="size-4 text-income" strokeWidth={1.5} aria-hidden="true" />}
                    <span className="num">{change > 0 ? '+' : '−'}{Math.abs(Math.round(change * 100))}%</span> vs {prevName}
                  </span>
                )
              }
            >
              <FitMoney value={summary.periodExpense} max={24} className="text-expense" />
            </Kpi>
            <Kpi label="Saved">
              <FitMoney value={summary.periodNet} max={24} signed className={summary.periodNet < 0 ? 'text-expense' : summary.periodNet > 0 ? 'text-income' : undefined} />
            </Kpi>
            <Kpi label="Savings rate" hint="Share of income not spent">
              <span className={cx('num', summary.savingsRate !== null && summary.savingsRate < 0 && 'text-danger')}>
                {summary.savingsRate === null ? '—' : `${Math.round(summary.savingsRate * 100)}%`}
              </span>
            </Kpi>
          </dl>

          <Section title="Income and spending, last 6 months">
            <div className="card p-5">
              <div className="mb-4 flex gap-6 text-sm text-fg-2">
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-income" aria-hidden="true" /> Income
                </span>
                <span className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-expense" aria-hidden="true" /> Spent
                </span>
              </div>
              <MonthlyBars rows={view.monthly} highlight={month} />
            </div>
          </Section>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[3fr_2fr]">
            <Section title="Spending by category">
              <div className="card p-5">
                {view.expenses.length === 0 ? (
                  <p className="text-sm text-fg-2">No spending in {monthLabel(month)}</p>
                ) : (
                  <>
                    <div className="mb-5">
                      <ShareBar rows={view.expenses} />
                    </div>
                    <ShareList rows={view.expenses} />
                  </>
                )}
              </div>
            </Section>

            <div className="space-y-8">
              <Section title={`Daily spending, ${monthLabel(month, 'long').split(' ')[0]}`}>
                <div className="card p-4">
                  <DailyBars rows={view.daily} />
                </div>
              </Section>

              {view.incomes.length > 0 && (
                <Section title="Income sources">
                  <div className="card p-5">
                    <ShareList rows={view.incomes} tone="income" />
                  </div>
                </Section>
              )}
            </div>
          </div>

          <PrintedEntries entries={entries} categories={categories} currency={currency} />
        </div>
      )}
    </div>
  );
}
