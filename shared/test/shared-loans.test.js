import { describe, expect, it } from 'vitest';
import { computeSummary, sharedLoansIn } from '../src/index.js';

const income = [{ id: 't1', type: 'income', amount: 5000000, date: '2026-09-01' }];

describe('loans shared from another account', () => {
  it('takes the money lent out of the balance and adds it to what is owed', () => {
    // B lent Rs 10,000 to A; A recorded it, so B only has the shared copy.
    const own = computeSummary({ transactions: income, month: '2026-09' });
    const s = computeSummary({ transactions: income, shared: [{ direction: 'lent', amount: 1000000, repaid: 0 }], month: '2026-09' });
    expect(s.balance).toBe(own.balance - 1000000);
    expect(s.owedToMe).toBe(1000000);
    expect(s.netWorth).toBe(own.netWorth);
  });

  it('adds money borrowed and counts repayments both ways', () => {
    const s = computeSummary({
      transactions: income,
      shared: [
        { direction: 'borrowed', amount: 300000, repaid: 100000 },
        { direction: 'lent', amount: 200000, repaid: 50000 },
      ],
      month: '2026-09',
    });
    expect(s.balance).toBe(5000000 + 300000 - 100000 - 200000 + 50000);
    expect(s.iOwe).toBe(200000);
    expect(s.owedToMe).toBe(150000);
    expect(s.netWorth).toBe(5000000);
  });

  it('converts a ledger kept in another currency at the given rate', () => {
    const shared = [
      { owner: { currency: 'NPR' }, loans: [{ id: 'l1', direction: 'lent', amount: 1000000, repaid: 250000 }] },
      { owner: { currency: 'USD' }, loans: [{ id: 'l2', direction: 'borrowed', amount: 5000, repaid: 0 }] },
    ];
    // Viewer keeps dollars; 1 USD buys 133.5 NPR.
    const { loans, missing } = sharedLoansIn(shared, 'USD', { NPR: 133.5 });
    expect(missing).toEqual([]);
    expect(loans[0]).toMatchObject({ direction: 'lent', amount: 7491, repaid: 1873, outstanding: 5618, currency: 'NPR' });
    expect(loans[1]).toMatchObject({ direction: 'borrowed', amount: 5000, repaid: 0 });
  });

  it('keeps a settled loan settled after converting', () => {
    const { loans } = sharedLoansIn([{ owner: { currency: 'NPR' }, loans: [{ direction: 'lent', amount: 333333, repaid: 333333 }] }], 'USD', { NPR: 133.5 });
    expect(loans[0].outstanding).toBe(0);
  });

  it('leaves out ledgers whose rate is not known yet', () => {
    const { loans, missing } = sharedLoansIn([{ owner: { currency: 'EUR' }, loans: [{ direction: 'lent', amount: 100, repaid: 0 }] }], 'NPR', null);
    expect(loans).toEqual([]);
    expect(missing).toEqual(['EUR']);
  });
});
