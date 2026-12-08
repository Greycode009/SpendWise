import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, StickyNote } from 'lucide-react';
import { LIMITS, PAYMENT_METHOD_LABELS, PAYMENT_METHODS, minorToInput, toMinor, todayISO } from '@spendwise/shared';
import { useCategories } from '../hooks/useFinance.js';
import { useData } from '../hooks/useData.jsx';
import { useOnline } from '../hooks/useOnline.js';
import { useToast } from './Toast.jsx';
import { AmountInput, ChipGroup, DateField, TextField } from './fields.jsx';
import { PAYMENT_ICONS, categoryIcon } from './icons.js';
import { Spinner } from './ui.jsx';
import { cx } from '../utils/format.js';

/** Income / expense form, used for both adding and editing. */
export default function TransactionForm({ type, initial, onDone, submitLabel = 'Save' }) {
  const { save } = useData();
  const toast = useToast();
  const online = useOnline();
  const categories = useCategories();
  const amountRef = useRef(null);

  const [amount, setAmount] = useState(initial ? minorToInput(initial.amount) : '');
  const [categoryId, setCategoryId] = useState(initial?.categoryId ?? null);
  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [description, setDescription] = useState(initial?.description ?? '');
  const [paymentMethod, setPaymentMethod] = useState(initial?.paymentMethod ?? (type === 'expense' ? 'cash' : null));
  const [note, setNote] = useState(initial?.note ?? '');
  const [showNote, setShowNote] = useState(Boolean(initial?.note));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const options = (categories || []).filter((c) => c.type === type);

  // Switching between Expense and Income on the Add screen: drop a category of the other type.
  useEffect(() => {
    if (categoryId && categories && !categories.some((c) => c.id === categoryId && c.type === type)) setCategoryId(null);
  }, [type, categories, categoryId]);

  async function submit(another = false) {
    if (saving) return;
    const minor = toMinor(amount);
    const next = {};
    if (!minor) next.amount = 'Enter an amount greater than zero';
    if (!date) next.date = 'Pick a date';
    setErrors(next);
    if (next.amount) amountRef.current?.focus();
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await save('transactions', {
        ...(initial || {}),
        type,
        amount: minor,
        categoryId,
        date,
        description: description.trim() || null,
        paymentMethod: type === 'expense' ? paymentMethod : (initial?.paymentMethod ?? null),
        note: note.trim() || null,
      });
      toast(online ? 'Saved' : 'Saved on this device, will sync when online', { tone: online ? 'success' : 'offline' });
      if (another) {
        setAmount('');
        setDescription('');
        setNote('');
        setErrors({});
        amountRef.current?.focus();
      } else {
        onDone?.();
      }
    } catch (err) {
      toast(err?.message ? `Could not save: ${err.message}` : 'Could not save. Try again', { tone: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
    >
      <AmountInput
        inputRef={amountRef}
        value={amount}
        onChange={(v) => {
          setAmount(v);
          setErrors((x) => ({ ...x, amount: null }));
        }}
        autoFocus={!initial}
        tone={type}
        error={errors.amount}
      />

      <fieldset>
        <legend className="field-label">Category</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {options.map((c) => {
            const Icon = categoryIcon(c.icon);
            const active = categoryId === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategoryId(active ? null : c.id)}
                aria-pressed={active}
                className={cx(
                  'flex min-h-18 flex-col items-center justify-center gap-2 rounded-lg border px-1 py-3 text-center text-xs leading-tight transition-colors duration-150 ease-out',
                  active ? 'border-accent bg-accent-soft text-accent-ink' : 'border-line bg-card text-fg-2 hover:border-line-strong hover:text-fg',
                )}
              >
                <Icon className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
                <span className="line-clamp-2">{c.name}</span>
              </button>
            );
          })}
          <Link
            to="/settings/categories"
            className="flex min-h-18 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong px-1 py-3 text-xs text-fg-3 transition-colors duration-150 ease-out hover:text-fg"
          >
            <Plus className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />
            New
          </Link>
        </div>
      </fieldset>

      <TextField
        label={type === 'income' ? 'Source or description' : 'Description'}
        value={description}
        onChange={setDescription}
        placeholder={type === 'income' ? 'September salary' : 'Lunch with the team'}
        maxLength={LIMITS.description}
      />

      <DateField value={date} onChange={(v) => { setDate(v); setErrors((x) => ({ ...x, date: null })); }} error={errors.date} />

      {type === 'expense' && (
        <ChipGroup
          label="Paid with"
          value={paymentMethod}
          onChange={setPaymentMethod}
          options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABELS[m], icon: PAYMENT_ICONS[m] }))}
        />
      )}

      {showNote ? (
        <TextField label="Note" value={note} onChange={setNote} multiline maxLength={LIMITS.note} placeholder="Anything to remember" />
      ) : (
        <button type="button" className="btn btn-ghost btn-sm -ml-3" onClick={() => setShowNote(true)}>
          <StickyNote className="size-4" strokeWidth={1.5} aria-hidden="true" /> Add a note
        </button>
      )}

      <div className="sticky bottom-0 -mx-4 flex gap-2 border-t border-line bg-page px-4 pt-4 pb-4 sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:pb-0">
        {!initial && (
          <button type="button" className="btn btn-secondary flex-1" disabled={saving} onClick={() => submit(true)}>
            Save and add another
          </button>
        )}
        <button type="submit" className="btn btn-primary flex-1" disabled={saving}>
          {saving && <Spinner className="size-4" label="Saving" />}
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
