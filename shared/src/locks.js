/**
 * Edit locks. A saved record can be corrected for a short window, then it is
 * part of the ledger for good:
 *
 *   transactions  edit and delete only within the window
 *   loans         edit and delete only within the window; money can always be
 *                 recorded against them (repayments)
 *   repayments    edit only within the window; delete at any time
 *   people        cannot be deleted while they have a locked loan
 *
 * The server enforces the same rules, so the app only uses these to decide
 * what to show.
 */
export const EDIT_WINDOW_MS = 5 * 60 * 1000;

/** Allowance for a phone clock that runs a little ahead or behind the server. */
export const CLOCK_SKEW_MS = 60 * 1000;

const time = (v) => (v instanceof Date ? v.getTime() : new Date(v).getTime());

/** Milliseconds left to edit a record created at `createdAt`, never negative. */
export function editTimeLeft(createdAt, now = Date.now()) {
  if (!createdAt) return EDIT_WINDOW_MS; // not saved yet
  const left = time(createdAt) + EDIT_WINDOW_MS - time(now);
  return Number.isFinite(left) ? Math.max(0, left) : 0;
}

export function isLocked(createdAt, now = Date.now()) {
  return editTimeLeft(createdAt, now) === 0;
}

/** Which actions a record allows right now. */
export function recordPermissions(entity, record, now = Date.now()) {
  const open = !isLocked(record?.createdAt, now);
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

/** "4:05" for a countdown. */
export function formatTimeLeft(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
