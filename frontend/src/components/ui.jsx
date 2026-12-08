/** Small shared UI building blocks. */
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { formatMoney, shiftMonth } from '@spendwise/shared';
import { useCurrency } from '../hooks/useSession.js';
import { avatarColor, cx, initials, monthLabel } from '../utils/format.js';
import { categoryIcon } from './icons.js';

// ------------------------------------------------------------ money

export function Money({ value, signed = false, className, compact = false }) {
  const currency = useCurrency();
  const n = Number(value || 0);
  const text = formatMoney(Math.abs(n), currency, { compact });
  const sign = signed ? (n > 0 ? '+' : n < 0 ? '−' : '') : n < 0 ? '−' : '';
  return <span className={cx('num whitespace-nowrap', className)}>{sign + text}</span>;
}

/**
 * A large figure that shrinks to fit its box instead of overflowing, so long
 * amounts like Rs 12,34,567.50 stay on one line on small phones.
 */
export function FitMoney({ value, max = 48, className, signed = false }) {
  const currency = useCurrency();
  const n = Number(value || 0);
  const sign = signed ? (n > 0 ? '+' : n < 0 ? '−' : '') : n < 0 ? '−' : '';
  const text = sign + formatMoney(Math.abs(n), currency);
  // Mono glyphs are ~0.6em wide; 100cqw is the width of the parent container.
  const fit = `min(${max}px, calc(100cqw / ${(text.length * 0.61).toFixed(2)}))`;
  return (
    <span className="block w-full [container-type:inline-size]">
      <span className={cx('num block leading-none whitespace-nowrap', className)} style={{ fontSize: fit }}>
        {text}
      </span>
    </span>
  );
}

// ------------------------------------------------------------ identity

const TILE = { lg: 'size-12 rounded-xl', md: 'size-10 rounded-lg', sm: 'size-8 rounded-lg' };
const GLYPH = { lg: 'size-5', md: 'size-[18px]', sm: 'size-4' };

/** Neutral tile with a line icon; the category colour is a small dot, never the icon. */
export function CategoryIcon({ category, size = 'md' }) {
  const Icon = categoryIcon(category?.icon);
  return (
    <span className={cx('relative grid shrink-0 place-items-center bg-raised text-fg-2', TILE[size])} aria-hidden="true">
      <Icon className={GLYPH[size]} strokeWidth={1.5} />
      {category?.color && (
        <span className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-card" style={{ backgroundColor: category.color }} />
      )}
    </span>
  );
}

export function Avatar({ name, size = 'md' }) {
  const dims = size === 'lg' ? 'size-12 text-base' : size === 'sm' ? 'size-8 text-xs' : 'size-10 text-sm';
  return (
    <span
      className={cx('grid shrink-0 place-items-center rounded-full font-medium text-white', dims)}
      style={{ backgroundColor: avatarColor(name) }}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

// ------------------------------------------------------------ layout pieces

export function Section({ title, action, children, className }) {
  const id = useId();
  return (
    <section className={cx('min-w-0', className)} aria-labelledby={title ? id : undefined}>
      {(title || action) && (
        <div className="mb-2 flex min-h-8 items-center justify-between">
          {title && (
            <h2 id={id} className="text-[15px] font-medium text-fg">
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ icon: Icon, title, text, action }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <span className="mb-4 grid size-12 place-items-center rounded-xl bg-raised text-fg-2">
          <Icon className="size-5" strokeWidth={1.5} aria-hidden="true" />
        </span>
      )}
      <p className="font-medium">{title}</p>
      {text && <p className="mt-1 max-w-xs text-sm text-fg-2">{text}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Spinner({ className, label = 'Loading' }) {
  return (
    <span
      className={cx('inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent', className)}
      role="status"
      aria-label={label}
    />
  );
}

/** Placeholder block while local data loads (static, no pulsing). */
export function Skeleton({ className }) {
  return <div className={cx('rounded-xl bg-raised', className)} aria-hidden="true" />;
}

/**
 * Single choice between a few options. A radio group for assistive tech,
 * with arrow-key navigation like native radios.
 */
export function Segmented({ options, value, onChange, className, size = 'md', label }) {
  const refs = useRef([]);
  const index = options.findIndex((o) => o.value === value);

  function onKeyDown(e) {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const next = (Math.max(0, index) + dir + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx('grid gap-1 rounded-lg bg-raised p-1', className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o, i) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            ref={(el) => (refs.current[i] = el)}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active || (index === -1 && i === 0) ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cx(
              'inline-flex items-center justify-center gap-2 rounded-md font-medium transition-colors duration-150 ease-out',
              size === 'sm' ? 'h-8 px-2 text-sm' : 'h-9 px-2 text-[15px]',
              active ? 'bg-card text-fg shadow-[0_1px_2px_rgb(0_0_0/0.06)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]' : 'text-fg-2 hover:text-fg',
              active && o.activeClass,
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function MonthSwitcher({ month, onChange, max }) {
  const next = shiftMonth(month, 1);
  return (
    <div className="flex items-center gap-1" role="group" aria-label="Month">
      <button type="button" className="btn btn-ghost btn-icon btn-sm size-9" onClick={() => onChange(shiftMonth(month, -1))} aria-label="Previous month">
        <ChevronLeft className="size-[18px]" strokeWidth={1.5} />
      </button>
      <span className="min-w-36 text-center text-[15px] font-medium" aria-live="polite">
        {monthLabel(month)}
      </span>
      <button
        type="button"
        className="btn btn-ghost btn-icon btn-sm size-9"
        onClick={() => onChange(next)}
        disabled={Boolean(max && next > max)}
        aria-label="Next month"
      >
        <ChevronRight className="size-[18px]" strokeWidth={1.5} />
      </button>
    </div>
  );
}

const PILL_STYLES = {
  open: 'text-fg-2',
  partial: 'text-warn',
  overdue: 'text-danger',
  settled: 'text-income',
  pending: 'text-fg-3',
  failed: 'text-danger',
};

/** Quiet status label: a dot and a word, no filled pill. */
export function Pill({ tone = 'pending', children }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 text-xs font-medium', PILL_STYLES[tone])}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {children}
    </span>
  );
}

export function ProgressBar({ value, tone = 'brand', label }) {
  const color = tone === 'lent' ? 'bg-lent' : tone === 'borrowed' ? 'bg-borrowed' : tone === 'expense' ? 'bg-expense' : 'bg-accent';
  const pct = Math.round(Math.min(1, Math.max(0, value || 0)) * 100);
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-raised"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
    >
      <div className={cx('h-full origin-left rounded-full transition-transform duration-500 ease-out', color)} style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}

// ------------------------------------------------------------ modal sheet

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Bottom sheet on phones, centred dialog on larger screens.
 * Escape and the backdrop close it, Tab stays inside it, and focus returns
 * to whatever opened it.
 */
export function Sheet({ open, onClose, title, description, children, footer }) {
  const panel = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current?.();
        return;
      }
      if (e.key !== 'Tab' || !panel.current) return;
      const items = [...panel.current.querySelectorAll(FOCUSABLE)];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const t = setTimeout(() => {
      const target = panel.current?.querySelector('[data-autofocus], input, select, textarea') || panel.current?.querySelector('button:not([data-close])');
      target?.focus();
    }, 50);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      clearTimeout(t);
      if (opener && typeof opener.focus === 'function' && document.contains(opener)) opener.focus();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="animate-fade absolute inset-0 bg-black/40" onClick={onClose} aria-hidden="true" />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        className="animate-sheet safe-bottom relative flex max-h-[92dvh] w-full flex-col rounded-t-2xl border border-line bg-card shadow-[0_8px_24px_rgb(0_0_0/0.12)] sm:max-w-md sm:rounded-2xl"
      >
        <div className="flex items-center justify-between gap-4 px-6 pt-5 pb-2">
          <h2 id={titleId} className="text-lg font-medium">
            {title}
          </h2>
          <button type="button" data-close className="btn btn-ghost btn-icon -mr-2 size-9" onClick={onClose} aria-label="Close">
            <X className="size-[18px]" strokeWidth={1.5} />
          </button>
        </div>
        {description && (
          <p id={descId} className="px-6 text-sm text-fg-2">
            {description}
          </p>
        )}
        <div className="overflow-y-auto px-6 pt-2 pb-6">{children}</div>
        {footer && <div className="border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmSheet({ open, onClose, onConfirm, title, message, confirmLabel = 'Delete', danger = true }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      setBusy(false);
      setError(null);
    }
  }, [open]);

  return (
    <Sheet open={open} onClose={busy ? () => {} : onClose} title={title} description={message}>
      {error && (
        <p className="mt-2 rounded-lg bg-danger-soft p-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy} data-autofocus>
          Cancel
        </button>
        <button
          type="button"
          className={cx('btn', danger ? 'btn-danger' : 'btn-primary')}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
              onClose();
            } catch (err) {
              setError(err?.message || 'That did not work. Try again');
              setBusy(false);
            }
          }}
        >
          {busy && <Spinner className="size-4" label="Working" />}
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}
