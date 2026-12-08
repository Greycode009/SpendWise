/**
 * Sharing loans with another SpendWise account.
 *
 *   1. The owner links a person in their ledger to an email address (invite).
 *   2. The user with that email accepts. From then on they can see the owner's
 *      loans with them, read-only and from their own side ("you owe Aarav").
 *   3. They send a settlement request ("I paid Rs 3,000 on Dec 8").
 *   4. The owner confirms it, which records a repayment in the owner's ledger
 *      (synced to the owner's devices like any other change), or declines it.
 *
 * The linked user never writes to the owner's ledger directly. They see each
 * loan's note (what it was for), but not the owner's note on the person, notes
 * on repayments, or what the owner calls them.
 */
import crypto from 'node:crypto';
import { LIMITS, dateToISO, enrichLoans, isoToDate } from '@spendwise/shared';
import { prisma } from '../lib/prisma.js';
import { AppError, badRequest, conflict, notFound } from '../utils/errors.js';
import { serialize } from '../utils/serialize.js';
import { upsertRecord } from './records.service.js';

const MIRROR = { lent: 'borrowed', borrowed: 'lent' };
const linkNotFound = () => notFound('Link not found');
const requestNotFound = () => notFound('Payment request not found');

const publicLink = (link) => ({
  id: link.id,
  personId: link.personId,
  email: link.email,
  status: link.status,
  createdAt: link.createdAt.toISOString(),
});

const publicRequest = (r) => ({
  id: r.id,
  loanId: r.loanId,
  amount: Number(r.amount),
  date: dateToISO(r.date),
  note: r.note,
  status: r.status,
  createdAt: r.createdAt.toISOString(),
  respondedAt: r.respondedAt?.toISOString() ?? null,
});

async function getUser(db, userId) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw notFound('User not found');
  return user;
}

// ------------------------------------------------------------ links

/** Link a person in the owner's ledger to an email address. Replaces an earlier link for that person. */
export async function invite(ownerId, { personId, email }) {
  return prisma.$transaction(async (tx) => {
    const owner = await getUser(tx, ownerId);
    if (owner.email.toLowerCase() === email) throw badRequest('That is your own email');
    const person = await tx.person.findUnique({ where: { id: personId } });
    if (!person || person.userId !== ownerId || person.deletedAt) throw notFound('Person not found');

    const existing = await tx.personLink.findUnique({ where: { personId } });
    if (existing?.email === email) return publicLink(existing);
    if (existing) await tx.personLink.delete({ where: { id: existing.id } });
    const link = await tx.personLink.create({ data: { ownerId, personId, email } });
    return publicLink(link);
  });
}

/** Accept an invite sent to the signed-in user's email. */
export async function acceptInvite(userId, linkId) {
  const user = await getUser(prisma, userId);
  const link = await prisma.personLink.findUnique({ where: { id: linkId } });
  if (!link || link.email !== user.email.toLowerCase() || link.ownerId === userId) throw linkNotFound();
  if (link.status === 'accepted') {
    if (link.inviteeId === userId) return publicLink(link);
    throw linkNotFound();
  }
  const updated = await prisma.personLink.update({ where: { id: linkId }, data: { status: 'accepted', inviteeId: userId } });
  return publicLink(updated);
}

/** Stop sharing (owner), leave (linked user) or decline an invite (invited user). Payment requests go with it. */
export async function removeLink(userId, linkId) {
  const user = await getUser(prisma, userId);
  const link = await prisma.personLink.findUnique({ where: { id: linkId } });
  const mayRemove =
    link &&
    (link.ownerId === userId ||
      link.inviteeId === userId ||
      (link.status === 'pending' && link.email === user.email.toLowerCase()));
  if (!mayRemove) throw linkNotFound();
  await prisma.personLink.delete({ where: { id: linkId } });
}

// ------------------------------------------------------------ overview

/** Everything about sharing the signed-in user needs to see, in one call. */
export async function overview(userId) {
  const user = await getUser(prisma, userId);
  const email = user.email.toLowerCase();

  const [invites, owned, shared, incoming] = await Promise.all([
    prisma.personLink.findMany({
      where: { email, status: 'pending', ownerId: { not: userId } },
      include: { owner: { select: { name: true, email: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.personLink.findMany({ where: { ownerId: userId } }),
    prisma.personLink.findMany({
      where: { inviteeId: userId, status: 'accepted', person: { deletedAt: null } },
      include: { owner: { select: { name: true, email: true, currency: true } } },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.settlementRequest.findMany({
      where: { toUserId: userId, status: 'pending', loan: { deletedAt: null } },
      include: { fromUser: { select: { name: true } }, loan: { select: { direction: true, personId: true, amount: true, date: true } } },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  // Loans the linked user can see, from their side of the ledger.
  const sharedOut = [];
  for (const link of shared) {
    const loans = await prisma.loan.findMany({
      where: { userId: link.ownerId, personId: link.personId, deletedAt: null },
      include: {
        repayments: { where: { deletedAt: null }, orderBy: { date: 'desc' } },
        settlements: { where: { fromUserId: userId }, orderBy: { createdAt: 'desc' }, take: 5 },
      },
      orderBy: { date: 'desc' },
    });
    const plain = loans.map((l) => serialize({ id: l.id, direction: l.direction, amount: l.amount, date: l.date, dueDate: l.dueDate }));
    const repayments = loans.flatMap((l) => l.repayments.map((r) => serialize({ id: r.id, loanId: r.loanId, amount: r.amount, date: r.date })));
    const enriched = enrichLoans(plain, repayments);
    sharedOut.push({
      linkId: link.id,
      owner: link.owner,
      loans: enriched.map((l, i) => ({
        id: l.id,
        // "You borrowed from Aarav" when Aarav's ledger says "I lent".
        direction: MIRROR[l.direction],
        amount: l.amount,
        repaid: l.repaid,
        outstanding: l.outstanding,
        status: l.status,
        date: l.date,
        dueDate: l.dueDate,
        note: loans[i].note ?? null,
        repayments: loans[i].repayments.map((r) => ({ amount: Number(r.amount), date: dateToISO(r.date) })),
        requests: loans[i].settlements.map(publicRequest),
      })),
    });
  }

  const personNames = new Map(
    (await prisma.person.findMany({ where: { id: { in: incoming.map((r) => r.loan.personId) } }, select: { id: true, name: true } })).map((p) => [p.id, p.name]),
  );

  return {
    invites: invites.map((l) => ({ id: l.id, from: l.owner, createdAt: l.createdAt.toISOString() })),
    links: owned.map(publicLink),
    shared: sharedOut,
    incoming: incoming.map((r) => ({
      ...publicRequest(r),
      from: { name: r.fromUser.name },
      personId: r.loan.personId,
      personName: personNames.get(r.loan.personId) ?? r.fromUser.name,
      loan: { direction: r.loan.direction, amount: Number(r.loan.amount), date: dateToISO(r.loan.date) },
    })),
  };
}

// ------------------------------------------------------------ settlement requests

/** The linked user says money changed hands on one of the owner's loans. */
export async function createRequest(userId, { loanId, amount, date, note }) {
  return prisma.$transaction(async (tx) => {
    const loan = await tx.loan.findUnique({ where: { id: loanId }, include: { person: { include: { link: true } } } });
    const link = loan?.person.link;
    if (!loan || loan.deletedAt || !link || link.status !== 'accepted' || link.inviteeId !== userId) throw notFound('Loan not found');

    const repaid = await tx.repayment.aggregate({ where: { loanId, deletedAt: null }, _sum: { amount: true } });
    const outstanding = Number(loan.amount) - Number(repaid._sum.amount ?? 0n);
    if (outstanding <= 0) throw conflict('This loan is already settled', 'SETTLED');
    if (amount > outstanding) throw badRequest(`That is more than the ${outstanding / 100} outstanding`);

    const waiting = await tx.settlementRequest.findFirst({ where: { loanId, fromUserId: userId, status: 'pending' } });
    if (waiting) throw conflict('You already have a payment on this loan waiting to be confirmed', 'REQUEST_PENDING');

    const created = await tx.settlementRequest.create({
      data: { linkId: link.id, loanId, fromUserId: userId, toUserId: loan.userId, amount: BigInt(amount), date: isoToDate(date), note: note ?? null },
    });
    return publicRequest(created);
  });
}

/** The owner confirms (recording a repayment) or declines a request. */
export async function respond(userId, requestId, accept) {
  return prisma.$transaction(async (tx) => {
    const request = await tx.settlementRequest.findUnique({ where: { id: requestId }, include: { fromUser: { select: { name: true } } } });
    if (!request || request.toUserId !== userId) throw requestNotFound();
    if (request.status !== 'pending') throw conflict('This payment was already answered', 'ALREADY_ANSWERED');

    if (!accept) {
      const declined = await tx.settlementRequest.update({ where: { id: requestId }, data: { status: 'declined', respondedAt: new Date() } });
      return { request: publicRequest(declined) };
    }

    const note = [`Confirmed with ${request.fromUser.name}`, request.note].filter(Boolean).join(' · ').slice(0, LIMITS.note);
    let repayment;
    try {
      ({ record: repayment } = await upsertRecord(
        tx,
        userId,
        'repayments',
        { id: crypto.randomUUID(), loanId: request.loanId, amount: Number(request.amount), date: dateToISO(request.date), note },
        new Date(),
      ));
    } catch (err) {
      // Usually: the loan was repaid or deleted since the request was sent.
      if (err instanceof AppError) throw conflict(`Can't record this payment: ${err.message}`, 'CANNOT_RECORD');
      throw err;
    }
    const accepted = await tx.settlementRequest.update({
      where: { id: requestId },
      data: { status: 'accepted', respondedAt: new Date(), repaymentId: repayment.id },
    });
    return { request: publicRequest(accepted), repayment: serialize(repayment) };
  });
}

/** The linked user withdraws a request that has not been answered yet. */
export async function cancelRequest(userId, requestId) {
  const request = await prisma.settlementRequest.findUnique({ where: { id: requestId } });
  if (!request || request.fromUserId !== userId) throw requestNotFound();
  if (request.status !== 'pending') throw conflict('This payment was already answered', 'ALREADY_ANSWERED');
  await prisma.settlementRequest.update({ where: { id: requestId }, data: { status: 'cancelled', respondedAt: new Date() } });
}
