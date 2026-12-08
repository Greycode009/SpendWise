import { describe, expect, it } from 'vitest';
import {
  EDIT_WINDOW_MS,
  EXPENSE_EDIT_WINDOW_MS,
  describeWindow,
  editTimeLeft,
  editWindow,
  formatTimeLeft,
  isLocked,
  recordPermissions,
} from '../src/index.js';

const created = '2026-12-08T10:00:00.000Z';
const at = (min) => new Date(Date.parse(created) + min * 60_000);

describe('edit locks', () => {
  it('allows changes for five minutes, then locks', () => {
    expect(editTimeLeft(created, at(0))).toBe(EDIT_WINDOW_MS);
    expect(isLocked(created, at(4.9))).toBe(false);
    expect(isLocked(created, at(5))).toBe(true);
    expect(editTimeLeft(created, at(60))).toBe(0);
  });

  it('treats an unsaved record as editable and a bad date as locked', () => {
    expect(isLocked(undefined)).toBe(false);
    expect(isLocked('not a date')).toBe(true);
  });

  it('gives each kind of record its own rules once locked', () => {
    const rec = { createdAt: created };
    expect(recordPermissions('transactions', rec, at(10))).toEqual({ edit: false, delete: false });
    expect(recordPermissions('loans', rec, at(10))).toEqual({ edit: false, delete: false });
    expect(recordPermissions('repayments', rec, at(10))).toEqual({ edit: false, delete: true });
    expect(recordPermissions('people', rec, at(10))).toEqual({ edit: true, delete: true });
    expect(recordPermissions('transactions', rec, at(1))).toEqual({ edit: true, delete: true });
  });

  it('keeps expenses open for a day, income for five minutes', () => {
    const expense = { createdAt: created, type: 'expense' };
    const income = { createdAt: created, type: 'income' };
    expect(editWindow('transactions', expense)).toBe(EXPENSE_EDIT_WINDOW_MS);
    expect(recordPermissions('transactions', expense, at(10))).toEqual({ edit: true, delete: true });
    expect(recordPermissions('transactions', expense, at(23 * 60))).toEqual({ edit: true, delete: true });
    expect(recordPermissions('transactions', expense, at(24 * 60))).toEqual({ edit: false, delete: false });
    expect(recordPermissions('transactions', income, at(10))).toEqual({ edit: false, delete: false });
    expect(editWindow('loans', { type: 'expense' })).toBe(EDIT_WINDOW_MS);
  });

  it('formats a countdown and a window', () => {
    expect(formatTimeLeft(245_000)).toBe('4:05');
    expect(formatTimeLeft(500)).toBe('0:01');
    expect(formatTimeLeft(EXPENSE_EDIT_WINDOW_MS - 60_000)).toBe('23 h 59 min');
    expect(describeWindow(EXPENSE_EDIT_WINDOW_MS)).toBe('1 day');
    expect(describeWindow(EDIT_WINDOW_MS)).toBe('5 minutes');
  });
});
