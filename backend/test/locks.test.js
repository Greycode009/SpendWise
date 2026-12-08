import { beforeAll, describe, expect, it } from 'vitest';
import { api, createUser, firstCategory, op, uuid } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';

const push = (user, ops) => api().post('/api/sync/push').set(user.auth).send({ ops });

/** Pretend a record was saved `minutes` ago. */
async function age(model, id, minutes = 10) {
  const then = new Date(Date.now() - minutes * 60_000);
  await prisma[model].update({ where: { id }, data: { createdAt: then, clientUpdatedAt: then } });
}

describe('edit locks', () => {
  let user;
  let food;
  beforeAll(async () => {
    user = await createUser();
    food = await firstCategory(user);
  });

  const newExpense = async () => {
    const res = await api()
      .post('/api/transactions')
      .set(user.auth)
      .send({ type: 'expense', amount: 25000, categoryId: food.id, date: '2026-12-01', description: 'Lunch' });
    return res.body.data;
  };

  it('lets an expense change for a day, then refuses edits and deletes', async () => {
    const tx = await newExpense();
    await age('transaction', tx.id, 23 * 60);
    expect((await api().patch(`/api/transactions/${tx.id}`).set(user.auth).send({ amount: 26000 })).status).toBe(200);

    await age('transaction', tx.id, 25 * 60);
    const edit = await api().patch(`/api/transactions/${tx.id}`).set(user.auth).send({ amount: 27000 });
    expect(edit.status).toBe(409);
    expect(edit.body.error).toMatchObject({ code: 'LOCKED', message: 'Expenses can only be changed for 1 day after saving' });
    expect((await api().delete(`/api/transactions/${tx.id}`).set(user.auth)).status).toBe(409);
    expect((await api().get(`/api/transactions/${tx.id}`).set(user.auth)).body.data.amount).toBe(26000);
  });

  it('locks income after 5 minutes, and a locked income entry cannot become an expense', async () => {
    const tx = (await api().post('/api/transactions').set(user.auth).send({ type: 'income', amount: 500000, date: '2026-12-01', description: 'Salary' })).body.data;
    expect((await api().patch(`/api/transactions/${tx.id}`).set(user.auth).send({ amount: 510000 })).status).toBe(200);

    await age('transaction', tx.id);
    const edit = await api().patch(`/api/transactions/${tx.id}`).set(user.auth).send({ amount: 520000 });
    expect(edit.status).toBe(409);
    expect(edit.body.error.message).toBe('Income entries can only be changed for 5 minutes after saving');
    expect((await api().patch(`/api/transactions/${tx.id}`).set(user.auth).send({ type: 'expense' })).status).toBe(409);
    expect((await api().delete(`/api/transactions/${tx.id}`).set(user.auth)).status).toBe(409);
  });

  it('rejects late sync changes but accepts an offline edit made in time and harmless re-sends', async () => {
    const tx = await newExpense();
    const created = await prisma.transaction.findUnique({ where: { id: tx.id } });
    await age('transaction', tx.id, 25 * 60);
    const createdAt = (await prisma.transaction.findUnique({ where: { id: tx.id } })).createdAt;
    const data = { type: 'expense', amount: 25000, categoryId: food.id, date: '2026-12-01', description: 'Lunch' };

    const late = await push(user, [op('transactions', 'upsert', tx.id, { ...data, amount: 1 })]);
    expect(late.body.results[0]).toMatchObject({ status: 'rejected' });

    const resend = await push(user, [op('transactions', 'upsert', tx.id, data)]);
    expect(resend.body.results[0].status).toBe('applied');

    // Edited on the phone 2 minutes after saving, while offline; it reaches the server much later.
    const madeInTime = new Date(createdAt.getTime() + 2 * 60_000).toISOString();
    const offline = await push(user, [op('transactions', 'upsert', tx.id, { ...data, amount: 30000 }, madeInTime)]);
    expect(offline.body.results[0].status).toBe('applied');
    expect(created.amount).toBe(25000n);

    const del = await push(user, [op('transactions', 'delete', tx.id)]);
    expect(del.body.results[0].status).toBe('rejected');
  });

  it('locks a loan but still takes payments, and repayments can always be deleted', async () => {
    const person = (await api().post('/api/people').set(user.auth).send({ name: 'Bijay' })).body.data;
    const loan = (await api().post('/api/loans').set(user.auth).send({ personId: person.id, direction: 'lent', amount: 10000, date: '2026-12-01' })).body.data;
    await age('loan', loan.id);

    expect((await api().patch(`/api/loans/${loan.id}`).set(user.auth).send({ amount: 20000 })).status).toBe(409);
    expect((await api().delete(`/api/loans/${loan.id}`).set(user.auth)).status).toBe(409);
    expect((await api().delete(`/api/people/${person.id}`).set(user.auth)).status).toBe(409);

    const rep = await api().post(`/api/loans/${loan.id}/repayments`).set(user.auth).send({ amount: 4000, date: '2026-12-02' });
    expect(rep.status).toBe(201);
    await age('repayment', rep.body.data.id);
    expect((await api().patch(`/api/repayments/${rep.body.data.id}`).set(user.auth).send({ amount: 5000 })).status).toBe(409);
    expect((await api().delete(`/api/repayments/${rep.body.data.id}`).set(user.auth)).status).toBe(204);

    const settle = await api().post(`/api/loans/${loan.id}/repayments`).set(user.auth).send({ amount: 10000, date: '2026-12-03' });
    expect(settle.status).toBe(201);
  });

  it('still lets a person be deleted while their loans are new', async () => {
    const person = (await api().post('/api/people').set(user.auth).send({ name: 'Typo' })).body.data;
    await api().post('/api/loans').set(user.auth).send({ personId: person.id, direction: 'lent', amount: 500, date: '2026-12-01' });
    expect((await api().delete(`/api/people/${person.id}`).set(user.auth)).status).toBe(204);
  });
});

describe('currency conversion', () => {
  it('converts every amount, locked or not, and keeps settled loans settled', async () => {
    const user = await createUser();
    const food = await firstCategory(user);
    const tx = (await api().post('/api/transactions').set(user.auth).send({ type: 'expense', amount: 125050, categoryId: food.id, date: '2026-12-01' })).body.data;
    const person = (await api().post('/api/people').set(user.auth).send({ name: 'Sita' })).body.data;
    const loan = (await api().post('/api/loans').set(user.auth).send({ personId: person.id, direction: 'lent', amount: 1000000, date: '2026-12-01' })).body.data;
    for (const amount of [333333, 333333, 333334]) await api().post(`/api/loans/${loan.id}/repayments`).set(user.auth).send({ amount, date: '2026-12-02' });
    await age('transaction', tx.id);
    await age('loan', loan.id);

    const res = await api().post('/api/auth/me/convert-currency').set(user.auth).send({ currency: 'USD', rate: 0.0074963 });
    expect(res.status).toBe(200);
    expect(res.body.user.currency).toBe('USD');
    expect(res.body.converted).toBe(5);

    expect((await api().get(`/api/transactions/${tx.id}`).set(user.auth)).body.data.amount).toBe(Math.round(125050 * 0.0074963));
    const converted = (await api().get(`/api/loans/${loan.id}`).set(user.auth)).body.data;
    const reps = (await api().get(`/api/loans/${loan.id}/repayments`).set(user.auth)).body.data;
    expect(reps.reduce((s, r) => s + r.amount, 0)).toBe(converted.amount);

    expect((await api().post('/api/auth/me/convert-currency').set(user.auth).send({ currency: 'XYZ', rate: 1 })).status).toBe(400);
    expect((await api().post('/api/auth/me/convert-currency').set(user.auth).send({ currency: 'EUR', rate: 0 })).status).toBe(400);
  });
});
