/**
 * Change the account currency and convert every amount at one exchange rate,
 * in a single database transaction.
 *
 * This is the one path allowed to change locked records: it rewrites amounts
 * proportionally and keeps every loan's repayments consistent (see
 * shared/src/convert.js). Other devices receive the new amounts on their next pull.
 */
import { convertLedger } from '@spendwise/shared';
import { prisma } from '../lib/prisma.js';
import { badRequest } from '../utils/errors.js';
import { serializeUser } from '../utils/serialize.js';

const live = (userId) => ({ where: { userId, deletedAt: null }, select: { id: true, amount: true } });

export async function convertCurrency(userId, { currency, rate }) {
  return prisma.$transaction(
    async (tx) => {
      const [transactions, loans, repayments] = await Promise.all([
        tx.transaction.findMany(live(userId)),
        tx.loan.findMany(live(userId)),
        tx.repayment.findMany({ where: { userId, deletedAt: null }, select: { id: true, amount: true, loanId: true, date: true } }),
      ]);
      const num = (rows) => rows.map((r) => ({ ...r, amount: Number(r.amount), date: r.date?.toISOString?.() }));

      let changes;
      try {
        changes = convertLedger({ transactions: num(transactions), loans: num(loans), repayments: num(repayments) }, rate);
      } catch (err) {
        if (err instanceof RangeError) throw badRequest(err.message);
        throw err;
      }

      const now = new Date();
      const write = (model, rows) =>
        Promise.all(rows.map(({ id, amount }) => tx[model].update({ where: { id }, data: { amount: BigInt(amount), clientUpdatedAt: now } })));
      await write('transaction', changes.transactions);
      await write('loan', changes.loans);
      await write('repayment', changes.repayments);

      const user = await tx.user.update({ where: { id: userId }, data: { currency } });
      const converted = changes.transactions.length + changes.loans.length + changes.repayments.length;
      return { user: serializeUser(user), converted };
    },
    { timeout: 60_000 },
  );
}
