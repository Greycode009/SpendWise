import { useMemo, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { LIMITS, minorToInput, toMinor, todayISO } from '@spendwise/shared';
import { usePeople } from '../hooks/useFinance.js';
import { useData } from '../hooks/useData.jsx';
import { useOnline } from '../hooks/useOnline.js';
import { useSharing } from '../hooks/useSharing.jsx';
import { useToast } from './Toast.jsx';
import { AmountInput, DateField, TextField } from './fields.jsx';
import { Avatar, Spinner } from './ui.jsx';
import { cx } from '../utils/format.js';

/**
 * Money lent / borrowed. Lets the user pick an existing person or type a new
 * name — the person is created locally in the same step (works offline).
 */
export default function LoanForm({ direction, initial, presetPersonId, minAmount = 0, onDone, submitLabel = 'Save' }) {
  const { save } = useData();
  const toast = useToast();
  const online = useOnline();
  const people = usePeople();
  const { links } = useSharing();

  const [amount, setAmount] = useState(initial ? minorToInput(initial.amount) : '');
  const [personId, setPersonId] = useState(initial?.personId ?? presetPersonId ?? null);
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const showNewInput = adding || (people && people.length === 0);
  const lent = direction === 'lent';
  // The person is linked to another SpendWise account, which sees each loan's note.
  const sharedWith = !adding && personId && links.some((l) => l.personId === personId) ? people?.find((p) => p.id === personId)?.name.split(' ')[0] : null;

  const sortedPeople = useMemo(() => people || [], [people]);

  async function submit(e) {
    e.preventDefault();
    const minor = toMinor(amount);
    const next = {};
    if (saving) return;
    if (!minor) next.amount = 'Enter an amount greater than zero';
    else if (minor < minAmount) next.amount = 'Amount cannot be less than what was already repaid';
    if (!personId && !newName.trim()) next.person = 'Choose a person or add a new one';
    if (!date) next.date = 'Pick a date';
    if (dueDate && date && dueDate < date) next.dueDate = 'Due date cannot be before the loan date';
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      let pid = personId;
      if (showNewInput && newName.trim()) {
        const person = await save('people', { name: newName.trim() });
        pid = person.id;
      }
      await save('loans', {
        ...(initial || {}),
        personId: pid,
        direction,
        amount: minor,
        date,
        dueDate: dueDate || null,
        note: note.trim() || null,
      });
      toast(online ? 'Saved' : 'Saved on this device, will sync when online', { tone: online ? 'success' : 'offline' });
      onDone?.(pid);
    } catch (err) {
      toast(err?.message ? `Could not save: ${err.message}` : 'Could not save. Try again', { tone: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-6" onSubmit={submit} noValidate>
      <AmountInput
        value={amount}
        onChange={(v) => {
          setAmount(v);
          setErrors((x) => ({ ...x, amount: null }));
        }}
        autoFocus={!initial}
        tone={direction}
        error={errors.amount}
        label={lent ? 'Amount lent' : 'Amount borrowed'}
      />

      <fieldset>
        <legend className="field-label">{lent ? 'Lent to' : 'Borrowed from'}</legend>
        {sortedPeople.length > 0 && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {sortedPeople.map((p) => {
              const active = personId === p.id && !showNewInput;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPersonId(p.id);
                    setAdding(false);
                    setErrors((x) => ({ ...x, person: null }));
                  }}
                  aria-pressed={active}
                  className={cx(
                    'flex w-20 shrink-0 flex-col items-center gap-2 rounded-lg border px-1 py-3 text-xs transition-colors duration-150 ease-out',
                    active ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line bg-card text-fg-2 hover:border-line-strong',
                  )}
                >
                  <Avatar name={p.name} />
                  <span className="w-full truncate text-center">{p.name}</span>
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={showNewInput}
              onClick={() => {
                setAdding(true);
                setPersonId(null);
              }}
              className={cx(
                'flex w-20 shrink-0 flex-col items-center gap-2 rounded-lg border border-dashed px-1 py-3 text-xs transition-colors duration-150 ease-out',
                showNewInput ? 'border-accent text-accent-ink' : 'border-line-strong text-fg-3 hover:text-fg',
              )}
            >
              <span className="grid size-10 place-items-center">
                <UserPlus className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
              </span>
              New person
            </button>
          </div>
        )}
        {showNewInput && (
          <input
            className="input mt-2"
            placeholder="Their name"
            value={newName}
            maxLength={LIMITS.name}
            autoComplete="off"
            onChange={(e) => {
              setNewName(e.target.value);
              setErrors((x) => ({ ...x, person: null }));
            }}
            aria-label="New person's name"
            aria-invalid={Boolean(errors.person)}
            aria-describedby={errors.person ? 'loan-person-err' : undefined}
          />
        )}
        {errors.person && (
          <p id="loan-person-err" className="mt-2 text-sm text-danger" role="alert">
            {errors.person}
          </p>
        )}
      </fieldset>

      <DateField label={lent ? 'Date lent' : 'Date borrowed'} value={date} onChange={setDate} error={errors.date} />
      <DateField label="Due date (optional)" value={dueDate} onChange={setDueDate} allowEmpty min={date} error={errors.dueDate} />
      <TextField
        label="Note"
        value={note}
        onChange={setNote}
        placeholder={lent ? 'For the bike repair' : 'Trip expenses'}
        maxLength={LIMITS.note}
        hint={sharedWith ? `${sharedWith} sees this note too` : undefined}
      />

      <div className="sticky bottom-0 -mx-4 border-t border-line bg-page px-4 pt-4 pb-4 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:pb-0">
        <button type="submit" className="btn btn-primary w-full" disabled={saving}>
          {saving && <Spinner className="size-4" label="Saving" />}
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
