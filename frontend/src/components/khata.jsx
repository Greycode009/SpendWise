/**
 * The khata: a person's loans and repayments written out like a page of the
 * paper ledger shopkeepers and families in Nepal keep for money lent. Ruled
 * lines, a red margin with the date to its left, a running balance, and an
 * inked चुक्ता (settled) stamp once everything is paid back.
 */
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney } from '@spendwise/shared';
import { useCurrency } from '../hooks/useSession.js';
import { cx, khataDate } from '../utils/format.js';

/** "1,250" without the currency symbol; the column header names the currency. */
function bare(minor, currency) {
  return formatMoney(Math.abs(minor), currency)
    .replace(/[^\d.,\s]/g, '')
    .trim();
}

/**
 * One line per loan and per repayment, oldest first, with the balance after
 * each line. Positive balance: they owe you. Negative: you owe them.
 */
export function khataLines(loans, repayments) {
  const byLoan = new Map(loans.map((l) => [l.id, l]));
  const lines = [
    ...loans.map((l) => ({
      key: `l-${l.id}`,
      loanId: l.id,
      date: l.date,
      at: l.createdAt || '',
      kind: l.direction === 'lent' ? 'lent' : 'borrowed',
      // Lending raises what they owe you; borrowing raises what you owe.
      delta: l.direction === 'lent' ? l.amount : -l.amount,
      note: l.note,
    })),
    ...repayments
      .filter((r) => byLoan.has(r.loanId))
      .map((r) => {
        const lent = byLoan.get(r.loanId).direction === 'lent';
        return {
          key: `r-${r.id}`,
          loanId: r.loanId,
          date: r.date,
          at: r.createdAt || '',
          kind: lent ? 'received' : 'paid',
          delta: lent ? -r.amount : r.amount,
          note: r.note,
        };
      }),
  ].sort((a, b) => (a.date + a.at).localeCompare(b.date + b.at));

  let balance = 0;
  return lines.map((line) => {
    balance += line.delta;
    return { ...line, balance };
  });
}

const KIND_LABEL = { lent: 'Lent', borrowed: 'Borrowed', received: 'Got back', paid: 'Paid back' };
// New debt in its direction's colour; money settling a debt in green.
const KIND_TONE = { lent: 'text-lent', borrowed: 'text-borrowed', received: 'text-income', paid: 'text-income' };
const toneOf = (balance) => (balance > 0 ? 'text-lent' : balance < 0 ? 'text-borrowed' : 'text-fg-3');

export function Stamp({ className }) {
  return (
    <span className={cx('khata-stamp', className)} aria-label="Settled">
      <span lang="ne" className="block text-[26px] leading-none">
        चुक्ता
      </span>
      <span className="mt-1 block font-mono text-[10px] leading-none">Settled</span>
    </span>
  );
}

export default function KhataPage({ person, loans, repayments }) {
  const currency = useCurrency();
  const lines = useMemo(() => khataLines(loans, repayments), [loans, repayments]);
  const first = person.name.split(' ')[0];
  const balance = lines.at(-1)?.balance ?? 0;
  const settled = lines.length > 0 && balance === 0;
  const since = lines[0] ? khataDate(lines[0].date, { year: true }) : null;

  return (
    <section className="khata relative overflow-hidden rounded-xl border border-line" aria-label={`Khata with ${person.name}`}>
      <header className="khata-head py-4 pr-5">
        <p className="flex items-baseline gap-2 text-sm text-fg-3">
          <span lang="ne" className="text-[17px] font-medium text-[var(--sw-margin)]">
            खाता
          </span>
          <span>{since ? `since ${since}` : 'nothing written yet'}</span>
        </p>
      </header>

      <div role="table" aria-label="Ledger" className="text-sm">
        <div role="row" className="khata-row khata-cols text-xs text-fg-3">
          <span role="columnheader" className="khata-date">
            Date
          </span>
          <span role="columnheader">Details</span>
          <span role="columnheader" className="text-right">
            {formatMoney(0, currency).replace(/[\d.,\s]/g, '') || currency}
          </span>
          <span role="columnheader" className="text-right">
            Balance
          </span>
        </div>

        <div className="khata-ruled">
          {lines.map((line) => (
            <Link
              key={line.key}
              to={`/loans/${line.loanId}`}
              role="row"
              className="khata-row khata-cols transition-colors duration-150 ease-out hover:bg-[var(--sw-rule)]"
            >
              <span role="cell" className="khata-date num text-xs text-fg-2">
                {khataDate(line.date)}
              </span>
              <span role="cell" className="min-w-0 truncate">
                <span className="text-fg">{KIND_LABEL[line.kind]}</span>
                {line.note && <span className="text-fg-3"> · {line.note}</span>}
              </span>
              <span role="cell" className={cx('num text-right', KIND_TONE[line.kind])}>
                {line.delta > 0 ? '+' : '−'}
                {bare(line.delta, currency)}
              </span>
              <span role="cell" className={cx('num text-right', toneOf(line.balance))}>
                {line.balance === 0 ? '0' : bare(line.balance, currency)}
                <span className="sr-only">{line.balance > 0 ? ' owed to you' : line.balance < 0 ? ' you owe' : ''}</span>
              </span>
            </Link>
          ))}
          {/* Empty ruled lines, like the rest of the page */}
          {Array.from({ length: lines.length ? 2 : 3 }, (_, i) => (
            <div key={i} className="khata-row" aria-hidden="true" />
          ))}
        </div>

        <div role="row" className="khata-total khata-cols">
          <span role="cell" className="khata-date" />
          <span role="cell" className="col-span-2 truncate text-fg-2">
            {balance > 0 ? `${first} owes you` : balance < 0 ? `You owe ${first}` : lines.length ? 'All square' : `No loans with ${first} yet`}
          </span>
          <span role="cell" className={cx('num text-right !text-[17px] font-medium', toneOf(balance))}>
            {bare(balance, currency)}
          </span>
        </div>
      </div>

      {/* Stamped over the blank lines above the total, like a real page */}
      {settled && <Stamp className="absolute right-6 bottom-[84px]" />}
    </section>
  );
}
