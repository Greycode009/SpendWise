/**
 * Loans another user recorded with you, seen from your side. You can't change
 * them; you send a payment, and they confirm it in their own account.
 */
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, Clock, HandCoins, Users, X } from 'lucide-react';
import { formatMoney, minorToInput, toMinor, todayISO } from '@spendwise/shared';
import PageHeader from '../components/PageHeader.jsx';
import { DateField, TextField } from '../components/fields.jsx';
import { ConfirmSheet, EmptyState, ProgressBar, Section, Sheet, Skeleton, Spinner } from '../components/ui.jsx';
import { useToast } from '../components/Toast.jsx';
import { useSharing } from '../hooks/useSharing.jsx';
import { errorMessage } from '../services/api.js';
import { cx, dayLabel, formatDate, relativeDays } from '../utils/format.js';

function SettleSheet({ open, onClose, loan, owner }) {
  const { act } = useSharing();
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const first = owner.name.split(' ')[0];
  const youOwe = loan?.direction === 'borrowed';

  // Fill in the full outstanding amount each time the sheet opens.
  useEffect(() => {
    if (!open || !loan) return;
    setAmount(minorToInput(loan.outstanding));
    setDate(todayISO());
    setNote('');
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loan?.id]);
  if (!loan) return null;

  async function submit(e) {
    e.preventDefault();
    const minor = toMinor(amount);
    if (!minor) return setError('Enter an amount greater than zero');
    if (minor > loan.outstanding) return setError(`That is more than the ${formatMoney(loan.outstanding, owner.currency)} outstanding`);
    if (!date) return setError('Pick a date');
    setBusy(true);
    try {
      await act((api) => api.post('/sharing/requests', { loanId: loan.id, amount: minor, date, note: note.trim() || null }));
      toast(`Sent to ${first} to confirm`);
      onClose();
    } catch (err) {
      setError(errorMessage(err, 'Could not send it. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={busy ? () => {} : onClose}
      title={youOwe ? `Pay back ${first}` : `Money from ${first}`}
      description={`${first} confirms it in their account, then it counts as repaid`}
    >
      <form onSubmit={submit} noValidate className="space-y-5">
        <TextField
          label={youOwe ? `Amount you paid (${owner.currency})` : `Amount you received (${owner.currency})`}
          inputMode="decimal"
          value={amount}
          onChange={(v) => {
            setAmount(v);
            setError(null);
          }}
          hint={`${formatMoney(loan.outstanding, owner.currency)} is still open`}
          error={error}
          required
        />
        <DateField value={date} onChange={setDate} />
        <TextField label="Note" value={note} onChange={setNote} placeholder="Paid by eSewa" maxLength={500} />
        <button type="submit" className="btn btn-primary w-full" disabled={busy}>
          {busy && <Spinner className="size-4" label="Sending" />}
          Send to {first} to confirm
        </button>
      </form>
    </Sheet>
  );
}

function SharedLoan({ loan, owner, onSettle, onCancel }) {
  const youOwe = loan.direction === 'borrowed';
  const first = owner.name.split(' ')[0];
  const money = (n) => formatMoney(n, owner.currency);
  const settled = loan.outstanding === 0;
  const pending = loan.requests.find((r) => r.status === 'pending');
  const latest = loan.requests[0];
  const Icon = youOwe ? ArrowDownLeft : ArrowUpRight;

  return (
    <div className="card p-5">
      <div className="flex items-start gap-3">
        <span className={cx('grid size-10 shrink-0 place-items-center rounded-lg bg-raised', youOwe ? 'text-borrowed' : 'text-lent')}>
          <Icon className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-medium">{youOwe ? `You borrowed from ${first}` : `${first} borrowed from you`}</p>
          <p className="text-sm text-fg-3">
            {formatDate(loan.date)}
            {loan.dueDate && !settled && ` · due ${relativeDays(loan.dueDate)}`}
          </p>
          {loan.note && <p className="mt-1 text-sm break-words text-fg-2">{loan.note}</p>}
        </div>
        {settled ? (
          <span className="stamp text-income">Settled</span>
        ) : (
          <span className={cx('num text-[15px]', youOwe ? 'text-borrowed' : 'text-lent')}>{money(loan.outstanding)}</span>
        )}
      </div>

      <div className="mt-4 space-y-2">
        <ProgressBar value={loan.amount ? loan.repaid / loan.amount : 1} tone={youOwe ? 'borrowed' : 'lent'} label="Repaid so far" />
        <p className="flex justify-between text-sm text-fg-3">
          <span>
            Repaid <span className="num">{money(loan.repaid)}</span>
          </span>
          <span>
            of <span className="num">{money(loan.amount)}</span>
          </span>
        </p>
      </div>

      {pending && (
        <div className="mt-4 flex items-center gap-3 rounded-lg bg-raised px-3 py-2 text-sm">
          <Clock className="size-4 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
          <span className="min-w-0 flex-1">
            Waiting for {first} to confirm <span className="num">{money(pending.amount)}</span>
          </span>
          <button type="button" className="btn btn-ghost btn-sm -mr-2 h-8" onClick={() => onCancel(pending)}>
            Withdraw
          </button>
        </div>
      )}
      {!pending && latest?.status === 'declined' && (
        <p className="mt-4 flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          <X className="size-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          {first} declined your payment of <span className="num">{money(latest.amount)}</span> from {dayLabel(latest.date)}
        </p>
      )}

      {!settled && !pending && (
        <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => onSettle(loan)}>
          <HandCoins className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
          {youOwe ? 'Settle' : 'Mark money received'}
        </button>
      )}

      {loan.repayments.length > 0 && (
        <ul className="mt-4 space-y-1 border-t border-dashed border-line-strong pt-3 text-sm">
          {loan.repayments.map((r, i) => (
            <li key={`${r.date}-${i}`} className="flex justify-between text-fg-2">
              <span>{dayLabel(r.date)}</span>
              <span className="num text-income">{money(r.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SharedLedger() {
  const { linkId } = useParams();
  const { shared, loaded, available, act } = useSharing();
  const navigate = useNavigate();
  const toast = useToast();
  const [settling, setSettling] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [leaving, setLeaving] = useState(false);
  const entry = shared.find((s) => s.linkId === linkId);

  if (!available && !loaded) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Shared loans" back="/people" />
        <EmptyState icon={Users} title="You're offline" text="Shared loans live in the other person's account. Connect to the internet to see them." />
      </div>
    );
  }
  if (!loaded) return <Skeleton className="mx-auto h-80 max-w-lg" />;
  if (!entry) {
    return (
      <div className="mx-auto max-w-lg">
        <PageHeader title="Shared loans" back="/people" />
        <EmptyState icon={Users} title="No longer shared" text="The other person stopped sharing these loans" />
      </div>
    );
  }

  const { owner, loans } = entry;
  const first = owner.name.split(' ')[0];
  const open = loans.filter((l) => l.outstanding > 0);
  const done = loans.filter((l) => l.outstanding === 0);
  const youOwe = open.filter((l) => l.direction === 'borrowed').reduce((t, l) => t + l.outstanding, 0);
  const owedToYou = open.filter((l) => l.direction === 'lent').reduce((t, l) => t + l.outstanding, 0);

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title={owner.name} subtitle="Shared from their account" back="/people" />

      <div className="card p-6">
        <p className="text-sm text-fg-2">{youOwe > owedToYou ? `You owe ${first}` : owedToYou > youOwe ? `${first} owes you` : 'All settled'}</p>
        <p className={cx('num mt-2 text-[32px] leading-none', youOwe > owedToYou ? 'text-borrowed' : owedToYou > youOwe ? 'text-lent' : 'text-fg-3')}>
          {formatMoney(Math.abs(youOwe - owedToYou), owner.currency)}
        </p>
        <p className="mt-3 text-sm text-fg-3">
          {first} keeps these records. Payments you send count once {first} confirms them.
        </p>
      </div>

      <div className="mt-8 space-y-8">
        <Section title="Open">
          {open.length ? (
            <div className="space-y-3">
              {open.map((l) => (
                <SharedLoan key={l.id} loan={l} owner={owner} onSettle={setSettling} onCancel={setCancelling} />
              ))}
            </div>
          ) : (
            <p className="card p-4 text-sm text-fg-2">Nothing open with {first}</p>
          )}
        </Section>
        {done.length > 0 && (
          <Section title="Settled">
            <div className="space-y-3">
              {done.map((l) => (
                <SharedLoan key={l.id} loan={l} owner={owner} onSettle={setSettling} onCancel={setCancelling} />
              ))}
            </div>
          </Section>
        )}
        <button type="button" className="btn btn-ghost w-full text-fg-2" onClick={() => setLeaving(true)}>
          Stop seeing {first}'s loans
        </button>
      </div>

      <SettleSheet open={Boolean(settling)} onClose={() => setSettling(null)} loan={settling} owner={owner} />
      <ConfirmSheet
        open={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        title="Withdraw this payment?"
        message={`${first} won't be asked to confirm it.`}
        confirmLabel="Withdraw"
        onConfirm={async () => {
          await act((api) => api.delete(`/sharing/requests/${cancelling.id}`));
          toast('Payment withdrawn');
        }}
      />
      <ConfirmSheet
        open={leaving}
        onClose={() => setLeaving(false)}
        title={`Stop seeing ${first}'s loans?`}
        message={`${first}'s records don't change. They can invite you again later.`}
        confirmLabel="Stop seeing"
        onConfirm={async () => {
          await act((api) => api.delete(`/sharing/links/${linkId}`));
          toast(`You no longer see ${first}'s loans`);
          navigate('/people', { replace: true });
        }}
      />
    </div>
  );
}
