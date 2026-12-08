/**
 * Currency conversion of a whole ledger.
 *
 * Every amount is multiplied by `rate` and rounded to whole minor units. Loans
 * keep their meaning after rounding: a settled loan stays exactly settled, and
 * a loan with something still outstanding keeps at least 1 minor unit open.
 */
import { MAX_AMOUNT_MINOR } from './money.js';

const alive = (r) => r && !r.deletedAt;

/** Parse a rate typed by the user ("0.0075", "1,33.5" is rejected). Returns null when invalid. */
export function parseRate(input) {
  const str = String(input ?? '').trim();
  if (!/^\d*\.?\d+$/.test(str) && !/^\d+\.$/.test(str)) return null;
  const n = Number(str);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** One amount in the new currency, never below 1 minor unit. */
export function convertMinor(minor, rate) {
  return Math.max(1, Math.round(Number(minor) * rate));
}

/**
 * @returns {{ transactions: {id, amount}[], loans: {id, amount}[], repayments: {id, amount}[] }}
 *   only the records whose amount changes.
 * @throws {RangeError} when a converted amount is larger than the app allows
 */
export function convertLedger({ transactions = [], loans = [], repayments = [] }, rate) {
  if (!(rate > 0) || !Number.isFinite(rate)) throw new RangeError('Rate must be a positive number');

  const out = { transactions: [], loans: [], repayments: [] };
  const check = (amount) => {
    if (amount > MAX_AMOUNT_MINOR) throw new RangeError('A converted amount is too large');
    return amount;
  };
  const changed = (list, record, amount) => {
    if (amount !== Math.round(Number(record.amount))) list.push({ id: record.id, amount: check(amount) });
  };

  for (const tx of transactions.filter(alive)) changed(out.transactions, tx, convertMinor(tx.amount, rate));

  const byLoan = new Map();
  for (const r of repayments.filter(alive)) {
    if (!byLoan.has(r.loanId)) byLoan.set(r.loanId, []);
    byLoan.get(r.loanId).push(r);
  }

  for (const loan of loans.filter(alive)) {
    const reps = (byLoan.get(loan.id) || []).slice().sort((a, b) => `${a.date}${a.id}`.localeCompare(`${b.date}${b.id}`));
    const oldRepaid = reps.reduce((s, r) => s + Math.round(Number(r.amount)), 0);
    let amount = convertMinor(loan.amount, rate);
    const newReps = reps.map((r) => convertMinor(r.amount, rate));
    const sum = () => newReps.reduce((s, n) => s + n, 0);

    if (reps.length && oldRepaid >= Math.round(Number(loan.amount))) {
      // Settled: the last repayment takes up the rounding so it still closes the loan exactly.
      const others = sum() - newReps[newReps.length - 1];
      if (amount - others >= 1) newReps[newReps.length - 1] = amount - others;
      else amount = sum();
    } else if (reps.length && sum() >= amount) {
      // Still open: rounding must not close it.
      amount = sum() + 1;
    }

    changed(out.loans, loan, amount);
    reps.forEach((r, i) => changed(out.repayments, r, newReps[i]));
  }

  return out;
}
