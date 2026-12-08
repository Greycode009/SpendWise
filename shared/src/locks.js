/**
 * Edit locks. A saved record can be corrected for a while, then it is part of
 * the ledger for good:
 *
 *   expenses      edit and delete within a day of saving
 *   income        edit and delete only within the 5-minute window
 *   loans         edit and delete only within the 5-minute window; money can
 *                 always be recorded against them (repayments)
 *   repayments    edit only within the 5-minute window; delete at any time
 *   people        cannot be deleted while they have a locked loan
 *
 * The server enforces the same rules, so the app only uses these to decide
 * what to show.
 */
export const EDIT_WINDOW_MS = 5 * 60 * 1000;

/** Expenses stay open longer: people often fix an amount or category later in the day. */
export const EXPENSE_EDIT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Allowance for a phone clock that runs a little ahead or behind the server. */
export const CLOCK_SKEW_MS = 60 * 1000;

/** How long a record stays editable after it is first saved. */
export function editWindow(entity, record) {
  return entity === 'transactions' && record?.type === 'expense' ? EXPENSE_EDIT_WINDOW_MS : EDIT_WINDOW_MS;
}

const time = (v) => (v instanceof Date ? v.getTime() : new Date(v).getTime());

/** Milliseconds left to edit a record created at `createdAt`, never negative. */
export function editTimeLeft(createdAt, now = Date.now(), windowMs = EDIT_WINDOW_MS) {
  if (!createdAt) return windowMs; // not saved yet
  const left = time(createdAt) + windowMs - time(now);
  return Number.isFinite(left) ? Math.max(0, left) : 0;
}

export function isLocked(createdAt, now = Date.now(), windowMs = EDIT_WINDOW_MS) {
  return editTimeLeft(createdAt, now, windowMs) === 0;
}

/** Which actions a record allows right now. */
export function recordPermissions(entity, record, now = Date.now()) {
  const open = !isLocked(record?.createdAt, now, editWindow(entity, record));
  switch (entity) {
    case 'transactions':
    case 'loans':
      return { edit: open, delete: open };
    case 'repayments':
      return { edit: open, delete: true };
    default:
      return { edit: true, delete: true };
  }
}

/** "4:05" under an hour, "23 h 59 min" above it. */
export function formatTimeLeft(ms) {
  const s = Math.ceil(ms / 1000);
  if (s >= 3600) {
    const m = Math.floor(s / 60);
    return `${Math.floor(m / 60)} h ${m % 60} min`;
  }
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** "1 day" or "5 minutes", for messages about a window. */
export function describeWindow(ms) {
  return ms >= 24 * 60 * 60 * 1000 ? '1 day' : `${Math.round(ms / 60_000)} minutes`;
}
