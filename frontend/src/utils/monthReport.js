/**
 * One month of the user's own money as a CSV: summary, categories, income
 * sources, day-by-day spending, the six months up to it, and every entry.
 */
import { PAYMENT_METHOD_LABELS, fromMinor, monthKey } from '@spendwise/shared';
import { csvLine as line, downloadCsv } from './csv.js';
import { monthLabel } from './format.js';

const alive = (t) => !t.deletedAt;
const pct = (share) => Math.round(share * 1000) / 10;

/** The month's live entries, oldest first. */
export function monthEntries(transactions, month) {
  return transactions
    .filter((t) => alive(t) && monthKey(t.date) === month)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')));
}

export function monthReportLines({ month, currency, view, transactions, categories }) {
  const { summary } = view;
  const entries = monthEntries(transactions, month);
  const money = (minor) => fromMinor(minor).toFixed(2);
  return [
    line('SpendWise monthly report'),
    line('Month', monthLabel(month, 'long')),
    line('Currency', currency),
    line('Generated', new Date().toLocaleString()),
    '',
    line('Summary', `Amount (${currency})`),
    line('Income', money(summary.periodIncome)),
    line('Spent', money(summary.periodExpense)),
    line('Saved', money(summary.periodNet)),
    line('Savings rate (%)', summary.savingsRate === null ? '' : Math.round(summary.savingsRate * 100)),
    line('Spent the month before', money(view.prevExpense)),
    line('Entries', entries.length),
    '',
    line('Spending by category', `Amount (${currency})`, 'Share (%)'),
    ...view.expenses.map((r) => line(r.name, money(r.total), pct(r.share))),
    '',
    line('Income sources', `Amount (${currency})`, 'Share (%)'),
    ...view.incomes.map((r) => line(r.name, money(r.total), pct(r.share))),
    '',
    line('Day', `Spent (${currency})`),
    ...view.daily.map((d) => line(d.date, money(d.expense))),
    '',
    line('Month', `Income (${currency})`, `Spent (${currency})`, `Saved (${currency})`),
    ...view.monthly.map((m) => line(monthLabel(m.month, 'long'), money(m.income), money(m.expense), money(m.net))),
    '',
    line('Date', 'Type', 'Category', 'Description', 'Payment method', `Amount (${currency})`, 'Note'),
    ...entries.map((t) =>
      line(
        t.date,
        t.type === 'income' ? 'Income' : 'Spending',
        categories.get(t.categoryId)?.name ?? 'Uncategorized',
        t.description ?? '',
        t.paymentMethod ? PAYMENT_METHOD_LABELS[t.paymentMethod] ?? t.paymentMethod : '',
        money(t.type === 'income' ? t.amount : -t.amount),
        t.note ?? '',
      ),
    ),
  ];
}

export function downloadMonthReport(args) {
  downloadCsv(`spendwise-${args.month}.csv`, monthReportLines(args));
}
