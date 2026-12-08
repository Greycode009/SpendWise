import { Lock, Timer } from 'lucide-react';
import { EDIT_WINDOW_MS, describeWindow, formatTimeLeft } from '@spendwise/shared';
import { cx } from '../utils/format.js';

/**
 * Tells the user how long a record stays editable, or that it is locked.
 * `what` names the record in the locked message, e.g. "entry" or "loan".
 */
export default function LockNote({ left, window: windowMs = EDIT_WINDOW_MS, what = 'entry', lockedText, className }) {
  if (left > 0) {
    return (
      <p className={cx('flex items-center gap-2 text-sm text-fg-2', className)}>
        <Timer className="size-4 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
        <span>
          You can change this {what} for <span className="num text-fg">{formatTimeLeft(left)}</span>
        </span>
      </p>
    );
  }
  return (
    <p className={cx('flex items-center gap-2 text-sm text-fg-2', className)}>
      <Lock className="size-4 shrink-0 text-fg-3" strokeWidth={1.5} aria-hidden="true" />
      <span>{lockedText || `Locked. A saved ${what} can only be changed for ${describeWindow(windowMs)}.`}</span>
    </p>
  );
}
