import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { HandCoins, Pencil, Trash2, Undo2 } from 'lucide-react';
import { Stamp } from '../components/khata.jsx';
import LockNote from '../components/LockNote.jsx';
import PageHeader from '../components/PageHeader.jsx';
import { LoanStatusPill, SyncMark } from '../components/rows.jsx';
import { RepaymentSheet } from '../components/sheets.jsx';
import { IncomingRequest } from '../components/sharing.jsx';
import { useSharing } from '../hooks/useSharing.jsx';
import { Avatar, ConfirmSheet, EmptyState, FitMoney, Money, ProgressBar, Section, Skeleton } from '../components/ui.jsx';
import { useToast } from '../components/Toast.jsx';
import { useData } from '../hooks/useData.jsx';
import { useEditLock } from '../hooks/useEditLock.js';
import { useLoan } from '../hooks/useFinance.js';
import { cx, dayLabel, formatDate, relativeDays } from '../utils/format.js';

/** One repayment: editable for 5 minutes after saving, deletable at any time. */
function RepaymentRow({ repayment: r, onEdit, onDelete }) {
  const lock = useEditLock('repayments', r);
  const body = (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-medium">
          {dayLabel(r.date)} <SyncMark status={r._status} />
        </span>
        {r.note && <span className="block truncate text-sm text-fg-3">{r.note}</span>}
      </span>
      <Money value={r.amount} className="text-[15px] text-income" />
    </>
  );
  return (
    <div className="flex min-h-14 items-center gap-2 pr-2">
      {lock.edit ? (
        <button
          type="button"
          className="row-link flex min-w-0 flex-1 items-center gap-3 self-stretch py-3 pl-4 text-left"
          onClick={() => onEdit(r)}
          aria-label={`Edit repayment from ${dayLabel(r.date)}`}
        >
          {body}
        </button>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4">{body}</div>
      )}
      <button type="button" className="btn btn-ghost btn-icon size-9 text-fg-3" onClick={() => onDelete(r)} aria-label={`Delete repayment from ${dayLabel(r.date)}`}>
        <Trash2 className="size-4" strokeWidth={1.5} />
      </button>
    </div>
  );
}

export default function LoanDetail() {
  const { id } = useParams();
  const loan = useLoan(id);
  const lock = useEditLock('loans', loan);
  const { incoming } = useSharing();
  const { remove } = useData();
  const navigate = useNavigate();
  const toast = useToast();
  const [repaying, setRepaying] = useState(false);
  const [editingRepayment, setEditingRepayment] = useState(null);
  const [confirm, setConfirm] = useState(null); // 'loan' | repayment object
  const deleted = useRef(false);

  if (loan === undefined || (!loan && deleted.current)) return <Skeleton className="mx-auto h-80 max-w-lg" />;
  if (!loan) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Loan not found" back="/people" />
        <EmptyState icon={HandCoins} title="This loan no longer exists" text="It may have been deleted on another device" />
      </div>
    );
  }

  const lent = loan.direction === 'lent';
  const name = loan.person?.name || 'Unknown';
  const settled = loan.outstanding === 0;

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader
        title={lent ? 'Money lent' : 'Money borrowed'}
        back={loan.person ? `/people/${loan.person.id}` : '/people'}
        actions={
          lock.edit && (
            <div className="flex gap-1">
              <Link to={`/loans/${loan.id}/edit`} className="btn btn-ghost btn-icon" aria-label="Edit loan">
                <Pencil className="size-5" strokeWidth={1.5} />
              </Link>
              <button type="button" className="btn btn-danger-ghost btn-icon" onClick={() => setConfirm('loan')} aria-label="Delete loan">
                <Trash2 className="size-5" strokeWidth={1.5} />
              </button>
            </div>
          )
        }
      />
      <LockNote
        left={lock.left}
        what="loan"
        lockedText="Locked. You can still record money against it and delete a wrong repayment."
        className="-mt-2 mb-6"
      />

      <div className="card p-6">
        <Link to={loan.person ? `/people/${loan.person.id}` : '/people'} className="-m-2 flex items-center gap-3 rounded-lg p-2 transition-colors duration-150 ease-out hover:bg-raised">
          <Avatar name={name} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{name}</p>
            <p className="text-sm text-fg-3">
              {lent ? 'You lent' : 'You borrowed'} on {formatDate(loan.date)}
            </p>
          </div>
          {!settled && <LoanStatusPill status={loan.status} />}
        </Link>

        <div className="relative mt-6">
          {settled && <Stamp className="absolute -top-1 right-0" />}
          <p className="text-sm text-fg-2">{settled ? 'Fully repaid' : lent ? 'Still to receive' : 'Still to pay'}</p>
          <span className="mt-2 block"><FitMoney value={settled ? loan.amount : loan.outstanding} max={40} className={settled ? 'text-fg-3' : lent ? 'text-lent' : 'text-borrowed'} /></span>
          <div className="mt-4 space-y-2">
            <ProgressBar value={loan.progress} tone={lent ? 'lent' : 'borrowed'} label="Repaid so far" />
            <p className="flex justify-between text-sm text-fg-3">
              <span>
                Repaid <Money value={loan.repaid} />
              </span>
              <span>
                of <Money value={loan.amount} />
              </span>
            </p>
          </div>
        </div>

        {(loan.dueDate || loan.note) && (
          <dl className="mt-6 space-y-2 border-t border-dashed border-line-strong pt-4 text-sm">
            {loan.dueDate && (
              <div className="flex justify-between gap-4">
                <dt className="text-fg-2">Due</dt>
                <dd className={cx(loan.status === 'overdue' && 'font-medium text-danger')}>
                  {formatDate(loan.dueDate)} {!settled && `(${relativeDays(loan.dueDate)})`}
                </dd>
              </div>
            )}
            {loan.note && (
              <div className="flex justify-between gap-4">
                <dt className="text-fg-2">Note</dt>
                <dd className="text-right">{loan.note}</dd>
              </div>
            )}
          </dl>
        )}

        {!settled && (
          <button type="button" className="btn btn-primary mt-6 w-full" onClick={() => setRepaying(true)}>
            {lent ? <HandCoins className="size-[18px]" strokeWidth={1.5} aria-hidden="true" /> : <Undo2 className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />}
            {lent ? 'Record money received' : 'Record repayment'}
          </button>
        )}
      </div>

      {incoming.some((r) => r.loanId === loan.id) && (
        <Section title="Payments to confirm" className="mt-8">
          <div className="space-y-3">
            {incoming
              .filter((r) => r.loanId === loan.id)
              .map((r) => (
                <IncomingRequest key={r.id} request={r} showLoan={false} />
              ))}
          </div>
        </Section>
      )}

      <Section title="Repayments" className="mt-8">
        {loan.repayments.length ? (
          <div className="list">
            {loan.repayments.map((r) => (
              <RepaymentRow key={r.id} repayment={r} onEdit={setEditingRepayment} onDelete={setConfirm} />
            ))}
          </div>
        ) : (
          <p className="card p-4 text-sm text-fg-2">No repayments yet</p>
        )}
      </Section>

      <RepaymentSheet open={repaying} onClose={() => setRepaying(false)} loan={loan} />
      <RepaymentSheet open={Boolean(editingRepayment)} onClose={() => setEditingRepayment(null)} loan={loan} repayment={editingRepayment} />
      <ConfirmSheet
        open={Boolean(confirm) && (confirm !== 'loan' || lock.delete)}
        onClose={() => setConfirm(null)}
        title={confirm === 'loan' ? 'Delete this loan?' : 'Delete this repayment?'}
        message={confirm === 'loan' ? 'The loan and all its repayments are deleted. This cannot be undone.' : 'The outstanding amount goes back up.'}
        onConfirm={async () => {
          if (confirm === 'loan') {
            deleted.current = true;
            try {
              await remove('loans', loan.id);
            } catch (err) {
              deleted.current = false;
              throw err;
            }
            toast('Loan deleted');
            navigate(loan.person ? `/people/${loan.person.id}` : '/people', { replace: true });
          } else {
            await remove('repayments', confirm.id);
            toast('Repayment deleted');
          }
        }}
      />
    </div>
  );
}
