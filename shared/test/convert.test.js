import { describe, expect, it } from 'vitest';
import { convertLedger, convertMinor, parseRate, MAX_AMOUNT_MINOR } from '../src/index.js';

const byId = (list) => Object.fromEntries(list.map((r) => [r.id, r.amount]));

describe('parseRate', () => {
  it('accepts positive decimals and rejects everything else', () => {
    expect(parseRate('0.0075')).toBe(0.0075);
    expect(parseRate('133.5')).toBe(133.5);
    expect(parseRate('.5')).toBe(0.5);
    expect(parseRate('2.')).toBe(2);
    expect(parseRate('0')).toBeNull();
    expect(parseRate('-1')).toBeNull();
    expect(parseRate('1,000')).toBeNull();
    expect(parseRate('abc')).toBeNull();
    expect(parseRate('')).toBeNull();
  });
});

describe('convertLedger', () => {
  it('converts transactions and never rounds an amount down to zero', () => {
    const out = convertLedger({ transactions: [{ id: 't1', amount: 125050 }, { id: 't2', amount: 10 }] }, 0.0075);
    expect(byId(out.transactions)).toEqual({ t1: 938, t2: 1 });
    expect(convertMinor(10, 0.0075)).toBe(1);
  });

  it('skips deleted records and records whose amount does not change', () => {
    const out = convertLedger(
      { transactions: [{ id: 'a', amount: 100 }, { id: 'b', amount: 500, deletedAt: '2026-01-01' }] },
      1,
    );
    expect(out.transactions).toEqual([]);
  });

  it('keeps a settled loan exactly settled after rounding', () => {
    const loans = [{ id: 'L', amount: 1000000 }];
    const repayments = [
      { id: 'r1', loanId: 'L', amount: 333333, date: '2026-01-01' },
      { id: 'r2', loanId: 'L', amount: 333333, date: '2026-01-02' },
      { id: 'r3', loanId: 'L', amount: 333334, date: '2026-01-03' },
    ];
    const rate = 0.0074963;
    const out = convertLedger({ loans, repayments }, rate);
    const loan = byId(out.loans).L;
    const reps = byId(out.repayments);
    expect(reps.r1 + reps.r2 + reps.r3).toBe(loan);
  });

  it('keeps an open loan open after rounding', () => {
    const out = convertLedger(
      { loans: [{ id: 'L', amount: 1000 }], repayments: [{ id: 'r', loanId: 'L', amount: 999, date: '2026-01-01' }] },
      0.001,
    );
    const loan = byId(out.loans).L ?? 1000;
    const rep = byId(out.repayments).r ?? 999;
    expect(rep).toBeLessThan(loan);
  });

  it('scales up as well as down', () => {
    const out = convertLedger(
      { loans: [{ id: 'L', amount: 10000 }], repayments: [{ id: 'r', loanId: 'L', amount: 2500, date: '2026-01-01' }] },
      133.4,
    );
    expect(byId(out.loans)).toEqual({ L: 1334000 });
    expect(byId(out.repayments)).toEqual({ r: 333500 });
  });

  it('rejects a bad rate and amounts over the limit', () => {
    expect(() => convertLedger({}, 0)).toThrow(RangeError);
    expect(() => convertLedger({ transactions: [{ id: 't', amount: MAX_AMOUNT_MINOR }] }, 2)).toThrow(RangeError);
  });
});
