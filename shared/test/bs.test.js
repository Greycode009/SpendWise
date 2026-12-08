import { describe, expect, it } from 'vitest';
import { formatBS, toBS, toNepaliDigits } from '../src/index.js';

describe('Bikram Sambat dates', () => {
  it('converts known dates', () => {
    // Nepali New Year 2083 fell on 14 April 2026.
    expect(toBS('2026-04-14')).toMatchObject({ year: 2083, month: 1, day: 1, monthName: 'Baisakh' });
    expect(toBS('2025-01-01')).toMatchObject({ year: 2081, month: 9, day: 17, monthName: 'Poush' });
    expect(toBS('2026-12-08')).toMatchObject({ year: 2083, month: 8, day: 22, monthName: 'Mangsir' });
  });

  it('formats in English or Nepali script', () => {
    expect(formatBS('2026-12-08')).toBe('Mangsir 22, 2083');
    expect(formatBS('2026-12-08', { year: false })).toBe('Mangsir 22');
    expect(formatBS('2026-12-08', { script: 'np' })).toBe('मंसिर २२, २०८३');
    expect(toNepaliDigits(1234)).toBe('१२३४');
  });

  it('returns nothing for dates it cannot convert', () => {
    expect(toBS('1900-01-01')).toBeNull();
    expect(toBS('not a date')).toBeNull();
    expect(formatBS(null)).toBe('');
  });
});
