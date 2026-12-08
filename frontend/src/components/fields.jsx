/** Form fields tuned for fast, thumb-friendly entry. */
import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { addDays, todayISO, formatMoney } from '@spendwise/shared';
import { useCurrency } from '../hooks/useSession.js';
import { cx } from '../utils/format.js';

export function FieldError({ id, children, center = false }) {
  if (!children) return null;
  return (
    <p id={id} className={cx('mt-2 text-sm text-danger', center && 'text-center')} role="alert">
      {children}
    </p>
  );
}

/** Big amount input. Accepts "1,250.50"; parent converts with toMinor(). */
export function AmountInput({ value, onChange, autoFocus, tone = 'expense', error, label = 'Amount', inputRef }) {
  const currency = useCurrency();
  const id = useId();
  const symbol = formatMoney(0, currency).replace(/[\d.,\s]/g, '') || currency;
  const color = { expense: 'text-expense', income: 'text-income', lent: 'text-lent', borrowed: 'text-borrowed' }[tone];
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div
        className={cx(
          'flex items-baseline justify-center gap-2 rounded-xl border bg-card px-4 py-6 transition-[border-color,box-shadow] duration-150 ease-out focus-within:border-accent focus-within:ring-3 focus-within:ring-accent-soft',
          error ? 'border-danger' : 'border-line-strong',
        )}
      >
        <span className="num text-2xl text-fg-3" aria-hidden="true">
          {symbol}
        </span>
        <input
          id={id}
          ref={inputRef}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="0"
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ''))}
          className={cx('num field-sizing-content max-w-[11ch] min-w-[1ch] bg-transparent text-5xl font-medium outline-none placeholder:text-fg-3/50', color)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-err` : undefined}
        />
      </div>
      <FieldError id={`${id}-err`} center>
        {error}
      </FieldError>
    </div>
  );
}

/** Date input with one-tap Today / Yesterday chips. */
export function DateField({ label = 'Date', value, onChange, allowEmpty = false, min, error }) {
  const id = useId();
  const today = todayISO();
  const yesterday = addDays(today, -1);
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        {!allowEmpty && (
          <>
            <button type="button" className={cx('chip', value === today && 'chip-active')} aria-pressed={value === today} onClick={() => onChange(today)}>
              Today
            </button>
            <button type="button" className={cx('chip', value === yesterday && 'chip-active')} aria-pressed={value === yesterday} onClick={() => onChange(yesterday)}>
              Yesterday
            </button>
          </>
        )}
        <input
          id={id}
          type="date"
          className="input h-9 w-auto min-w-40 flex-1"
          value={value || ''}
          min={min}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-err` : undefined}
        />
        {allowEmpty && value && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange('')}>
            Clear
          </button>
        )}
      </div>
      <FieldError id={`${id}-err`}>{error}</FieldError>
    </div>
  );
}

export function TextField({ label, value, onChange, placeholder, maxLength, multiline = false, type = 'text', autoComplete, required, error, hint, inputMode }) {
  const id = useId();
  const Tag = multiline ? 'textarea' : 'input';
  const describedBy = [error && `${id}-err`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <Tag
        id={id}
        type={multiline ? undefined : type}
        rows={multiline ? 3 : undefined}
        className={cx('input', multiline && 'resize-none')}
        value={value ?? ''}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete}
        inputMode={inputMode}
        required={required}
        aria-required={required || undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-2 text-sm text-fg-3">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-err`}>{error}</FieldError>
    </div>
  );
}

/** Password input with a button that shows or hides what was typed. */
export function PasswordField({ label = 'Password', value, onChange, autoComplete, required, error, hint }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const describedBy = [error && `${id}-err`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className="input pr-12"
          value={value ?? ''}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required={required}
          aria-required={required || undefined}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-fg-3 transition-colors duration-150 ease-out hover:text-fg"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          aria-controls={id}
        >
          {visible ? <EyeOff className="size-[18px]" strokeWidth={1.5} aria-hidden="true" /> : <Eye className="size-[18px]" strokeWidth={1.5} aria-hidden="true" />}
        </button>
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-2 text-sm text-fg-3">
          {hint}
        </p>
      )}
      <FieldError id={`${id}-err`}>{error}</FieldError>
    </div>
  );
}

export function ChipGroup({ label, options, value, onChange, allowNone = true }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={label ? id : undefined}>
      {label && (
        <p id={id} className="field-label">
          {label}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className={cx('chip', value === o.value && 'chip-active')}
            onClick={() => onChange(allowNone && value === o.value ? null : o.value)}
            aria-pressed={value === o.value}
          >
            {o.icon && <o.icon className="size-4" strokeWidth={1.5} aria-hidden="true" />}
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
