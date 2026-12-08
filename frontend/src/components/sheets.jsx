/** Small modal forms: person, repayment, category. */
import { useEffect, useState } from 'react';
import { LIMITS, TRANSACTION_TYPES, formatMoney, isLocked, minorToInput, toMinor, todayISO } from '@spendwise/shared';
import { useData } from '../hooks/useData.jsx';
import { useCurrency } from '../hooks/useSession.js';
import { useToast } from './Toast.jsx';
import { DateField, TextField } from './fields.jsx';
import { CATEGORY_ICONS } from './icons.js';
import { Segmented, Sheet, Spinner } from './ui.jsx';
import { cx } from '../utils/format.js';

/** Run a save, keep the sheet open and show the reason if it fails. */
function useSubmit(onError) {
  const [busy, setBusy] = useState(false);
  async function run(fn) {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      onError(err?.message || 'Could not save. Try again');
    } finally {
      setBusy(false);
    }
  }
  return [busy, run];
}

function SubmitButton({ busy, children }) {
  return (
    <button type="submit" className="btn btn-primary w-full" disabled={busy}>
      {busy && <Spinner className="size-4" label="Saving" />}
      {children}
    </button>
  );
}

export function PersonSheet({ open, onClose, person, onSaved }) {
  const { save } = useData();
  const toast = useToast();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, run] = useSubmit((msg) => toast(msg, { tone: 'error' }));

  useEffect(() => {
    if (open) {
      setName(person?.name ?? '');
      setPhone(person?.phone ?? '');
      setNote(person?.note ?? '');
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, person?.id]);

  function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setError('Enter a name');
    run(async () => {
      const saved = await save('people', { ...(person || {}), name: name.trim(), phone: phone.trim() || null, note: note.trim() || null });
      toast(person ? 'Person updated' : 'Person added');
      onClose();
      onSaved?.(saved);
    });
  }

  return (
    <Sheet open={open} onClose={onClose} title={person ? 'Edit person' : 'Add person'}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <TextField
          label="Name"
          value={name}
          onChange={(v) => {
            setName(v);
            setError(null);
          }}
          maxLength={LIMITS.name}
          error={error}
          autoComplete="off"
          required
        />
        <TextField label="Phone (optional)" type="tel" inputMode="tel" value={phone} onChange={setPhone} maxLength={LIMITS.phone} autoComplete="off" />
        <TextField label="Note (optional)" value={note} onChange={setNote} maxLength={LIMITS.note} />
        <SubmitButton busy={busy}>{person ? 'Save changes' : 'Add person'}</SubmitButton>
      </form>
    </Sheet>
  );
}

export function RepaymentSheet({ open, onClose, loan, repayment }) {
  const { save } = useData();
  const toast = useToast();
  const currency = useCurrency();
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, run] = useSubmit(setError);

  // The most this repayment can be: what is outstanding (+ its own amount when editing).
  const max = loan ? loan.outstanding + (repayment?.amount || 0) : 0;

  useEffect(() => {
    if (open && loan) {
      setAmount(minorToInput(repayment ? repayment.amount : loan.outstanding));
      setDate(repayment?.date ?? todayISO());
      setNote(repayment?.note ?? '');
      setError(null);
    }
    // Only reset when the sheet opens (not when a background sync refreshes the loan).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loan?.id, repayment?.id]);

  if (!loan) return null;
  const lent = loan.direction === 'lent';

  function submit(e) {
    e.preventDefault();
    if (repayment && isLocked(repayment.createdAt)) return setError('This repayment is locked now. Delete it and record it again if it is wrong.');
    const minor = toMinor(amount);
    if (!minor) return setError('Enter an amount greater than zero');
    if (minor > max) return setError(`That is more than the ${formatMoney(max, currency)} outstanding`);
    if (!date) return setError('Pick a date');
    run(async () => {
      await save('repayments', { ...(repayment || {}), loanId: loan.id, amount: minor, date, note: note.trim() || null });
      toast(minor === max ? 'Loan settled' : 'Repayment recorded');
      onClose();
    });
  }

  return (
    <Sheet open={open} onClose={onClose} title={repayment ? 'Edit repayment' : lent ? 'Record money received' : 'Record money paid back'}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <div>
          <label className="field-label" htmlFor="repay-amount">
            Amount
          </label>
          <div className="flex gap-2">
            <input
              id="repay-amount"
              className="input num text-lg"
              inputMode="decimal"
              autoComplete="off"
              value={amount}
              aria-invalid={Boolean(error)}
              aria-describedby="repay-amount-help"
              onChange={(e) => {
                setAmount(e.target.value.replace(/[^\d.,]/g, ''));
                setError(null);
              }}
            />
            <button type="button" className="btn btn-secondary shrink-0" onClick={() => setAmount(minorToInput(max))}>
              Full amount
            </button>
          </div>
          <p id="repay-amount-help" className={cx('mt-2 text-sm', error ? 'text-danger' : 'text-fg-3')} role={error ? 'alert' : undefined}>
            {error || (
              <>
                Outstanding <span className="num">{formatMoney(max, currency)}</span>
              </>
            )}
          </p>
        </div>
        <DateField value={date} onChange={setDate} />
        <TextField label="Note (optional)" value={note} onChange={setNote} maxLength={LIMITS.note} />
        <SubmitButton busy={busy}>Save repayment</SubmitButton>
      </form>
    </Sheet>
  );
}

const COLORS = [
  ['#e0773a', 'Orange'],
  ['#d4a72c', 'Mustard'],
  ['#7da344', 'Olive'],
  ['#2f9e72', 'Green'],
  ['#1f8a86', 'Teal'],
  ['#3b82c4', 'Blue'],
  ['#5b6bd6', 'Indigo'],
  ['#8a63c9', 'Violet'],
  ['#c157a6', 'Plum'],
  ['#d9536b', 'Rose'],
  ['#c8463d', 'Red'],
  ['#78716c', 'Stone'],
];

export function CategorySheet({ open, onClose, category }) {
  const { save } = useData();
  const toast = useToast();
  const [name, setName] = useState('');
  const [type, setType] = useState('expense');
  const [icon, setIcon] = useState(CATEGORY_ICONS[0][0]);
  const [color, setColor] = useState(COLORS[0][0]);
  const [error, setError] = useState(null);
  const [busy, run] = useSubmit((msg) => toast(msg, { tone: 'error' }));

  useEffect(() => {
    if (open) {
      setName(category?.name ?? '');
      setType(category?.type ?? 'expense');
      setIcon(category?.icon ?? CATEGORY_ICONS[0][0]);
      setColor(category?.color ?? COLORS[0][0]);
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, category?.id]);

  function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setError('Enter a name');
    run(async () => {
      await save('categories', { ...(category || {}), name: name.trim(), type, icon: icon || null, color });
      toast(category ? 'Category updated' : 'Category added');
      onClose();
    });
  }

  return (
    <Sheet open={open} onClose={onClose} title={category ? 'Edit category' : 'New category'}>
      <form className="space-y-6" onSubmit={submit} noValidate>
        {!category && (
          <Segmented
            label="Category type"
            value={type}
            onChange={setType}
            options={TRANSACTION_TYPES.map((t) => ({ value: t, label: t === 'income' ? 'Income' : 'Expense' }))}
          />
        )}
        <TextField
          label="Name"
          value={name}
          onChange={(v) => {
            setName(v);
            setError(null);
          }}
          maxLength={LIMITS.name}
          error={error}
          required
        />
        <fieldset>
          <legend className="field-label">Icon</legend>
          <div className="grid grid-cols-8 gap-1">
            {CATEGORY_ICONS.map(([key, Icon, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setIcon(key)}
                aria-pressed={icon === key}
                aria-label={label}
                title={label}
                className={cx(
                  'grid aspect-square place-items-center rounded-lg transition-colors duration-150 ease-out',
                  icon === key ? 'bg-accent-soft text-accent-ink ring-1 ring-accent' : 'text-fg-2 hover:bg-raised',
                )}
              >
                <Icon className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="field-label">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {COLORS.map(([c, label]) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={cx('size-8 rounded-full ring-offset-2 ring-offset-card transition-shadow duration-150', color === c && 'ring-2 ring-fg')}
                style={{ backgroundColor: c }}
                aria-pressed={color === c}
                aria-label={label}
                title={label}
              />
            ))}
          </div>
        </fieldset>
        <SubmitButton busy={busy}>{category ? 'Save changes' : 'Add category'}</SubmitButton>
      </form>
    </Sheet>
  );
}
