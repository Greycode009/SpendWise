import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, CloudUpload, TriangleAlert } from 'lucide-react';
import { PAYMENT_METHOD_LABELS, todayISO } from '@spendwise/shared';
import { Avatar, CategoryIcon, Money, Pill, ProgressBar } from './ui.jsx';
import { cx, dayLabel, formatDate, relativeDays } from '../utils/format.js';

export function SyncMark({ status }) {
  if (status === 'pending')
    return (
      <span className="inline-flex shrink-0 text-fg-3" title="Saved on this device, waiting to sync">
        <CloudUpload className="size-3.5" strokeWidth={1.5} aria-hidden="true" />
        <span className="sr-only">Waiting to sync</span>
      </span>
    );
  if (status === 'failed')
    return (
      <span className="inline-flex shrink-0 text-danger" title="Sync failed">
        <TriangleAlert className="size-3.5" strokeWidth={1.5} aria-hidden="true" />
        <span className="sr-only">Sync failed</span>
      </span>
    );
  return null;
}

export function TransactionRow({ tx, category, showDate = false }) {
  const isIncome = tx.type === 'income';
  const title = tx.description || category?.name || (isIncome ? 'Income' : 'Expense');
  const meta = [category && tx.description ? category.name : null, tx.paymentMethod ? PAYMENT_METHOD_LABELS[tx.paymentMethod] : null, showDate ? dayLabel(tx.date) : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <Link to={`/transactions/${tx.id}`} className="row-link flex min-h-16 items-center gap-3 px-4 py-3">
      <CategoryIcon category={category} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2">
          <span className="truncate font-medium">{title}</span>
          <SyncMark status={tx._status} />
        </p>
        {meta && <p className="truncate text-sm text-fg-3">{meta}</p>}
      </div>
      <Money value={isIncome ? tx.amount : -tx.amount} signed className={cx('text-[15px]', isIncome ? 'text-income' : 'text-expense')} />
      <span className="sr-only">{isIncome ? 'income' : 'expense'}</span>
    </Link>
  );
}

const STATUS_LABEL = { open: 'Open', partial: 'Partly repaid', overdue: 'Overdue', settled: 'Settled' };

export function LoanStatusPill({ status }) {
  if (status === 'settled')
    return (
      <span className="stamp text-income" aria-label="Settled">
        Settled
      </span>
    );
  return <Pill tone={status}>{STATUS_LABEL[status]}</Pill>;
}

function DueText({ due }) {
  const today = todayISO();
  if (due < today) {
    const days = Math.round((new Date(today) - new Date(due)) / 86_400_000);
    return <span className="text-warn">Overdue {days === 1 ? '1 day' : `${days} days`}</span>;
  }
  return <span>Due {relativeDays(due)}</span>;
}

export function LoanRow({ loan, person, showPerson = true }) {
  const lent = loan.direction === 'lent';
  const Icon = lent ? ArrowUpRight : ArrowDownLeft;
  const settled = loan.outstanding === 0;
  return (
    <Link to={`/loans/${loan.id}`} className="row-link block px-4 py-3">
      <div className="flex items-center gap-3">
        {showPerson && person ? (
          <Avatar name={person.name} />
        ) : (
          <span className={cx('grid size-10 shrink-0 place-items-center rounded-lg bg-raised', lent ? 'text-lent' : 'text-borrowed')}>
            <Icon className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2">
            <span className="truncate font-medium">
              {showPerson && person ? person.name : lent ? 'You lent' : 'You borrowed'}
              {showPerson && person && <span className="font-normal text-fg-3"> · {lent ? 'lent' : 'borrowed'}</span>}
            </span>
            <SyncMark status={loan._status} />
          </p>
          <p className="truncate text-sm text-fg-3">
            {/* The due date matters more than the start date, so it leads and survives truncation. */}
            {loan.dueDate && !settled && <DueText due={loan.dueDate} />}
            {loan.dueDate && !settled && ' · '}
            {formatDate(loan.date)}
            {loan.note && ` · ${loan.note}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Money value={settled ? loan.amount : loan.outstanding} className={cx('text-[15px]', settled ? 'text-fg-3' : lent ? 'text-lent' : 'text-borrowed')} />
          <LoanStatusPill status={loan.status} />
        </div>
      </div>
      {loan.repaid > 0 && !settled && (
        <div className="mt-3 flex items-center gap-3 pl-[52px] text-xs text-fg-3">
          <ProgressBar value={loan.progress} tone={lent ? 'lent' : 'borrowed'} label="Repaid" />
          <span className="whitespace-nowrap">
            <Money value={loan.repaid} /> of <Money value={loan.amount} />
          </span>
        </div>
      )}
    </Link>
  );
}

/** Group a date-sorted list under day headers. */
export function groupByDay(items) {
  const groups = [];
  for (const item of items) {
    const last = groups[groups.length - 1];
    if (last && last.date === item.date) last.items.push(item);
    else groups.push({ date: item.date, items: [item] });
  }
  return groups;
}
