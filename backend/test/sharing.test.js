import { beforeEach, describe, expect, it } from 'vitest';
import { api, createUser } from './helpers.js';

const get = (user, url) => api().get(url).set(user.auth);
const post = (user, url, body = {}) => api().post(url).set(user.auth).send(body);
const del = (user, url) => api().delete(url).set(user.auth);

describe('sharing loans with another account', () => {
  let owner; // Sita, who lent the money
  let friend; // Aarav, who owes it, with his own SpendWise account
  let stranger;
  let person;
  let loan;

  beforeEach(async () => {
    owner = await createUser({ name: 'Sita' });
    friend = await createUser({ name: 'Aarav' });
    stranger = await createUser({ name: 'Mallory' });
    person = (await post(owner, '/api/people', { name: 'Aarav from work', note: 'private note' })).body.data;
    loan = (await post(owner, '/api/loans', { personId: person.id, direction: 'lent', amount: 500000, date: '2026-11-18', note: 'bike repair' })).body.data;
  });

  async function link() {
    const invite = await post(owner, '/api/sharing/links', { personId: person.id, email: friend.email.toUpperCase() });
    expect(invite.status).toBe(201);
    expect((await post(friend, `/api/sharing/links/${invite.body.link.id}/accept`)).status).toBe(200);
    return invite.body.link;
  }

  it('shows the invite only to the invited email, and shares loans once accepted', async () => {
    const invite = (await post(owner, '/api/sharing/links', { personId: person.id, email: friend.email })).body.link;
    expect(invite).toMatchObject({ personId: person.id, email: friend.email, status: 'pending' });

    const before = (await get(friend, '/api/sharing')).body;
    expect(before.invites).toEqual([expect.objectContaining({ id: invite.id, from: { name: 'Sita', email: owner.email } })]);
    expect(before.shared).toEqual([]);
    expect((await get(stranger, '/api/sharing')).body.invites).toEqual([]);
    expect((await post(stranger, `/api/sharing/links/${invite.id}/accept`)).status).toBe(404);

    await post(friend, `/api/sharing/links/${invite.id}/accept`);
    const after = (await get(friend, '/api/sharing')).body;
    expect(after.invites).toEqual([]);
    expect(after.shared).toHaveLength(1);
    const [shared] = after.shared;
    expect(shared.owner).toMatchObject({ name: 'Sita', currency: 'NPR' });
    expect(shared.loans).toEqual([
      expect.objectContaining({ id: loan.id, direction: 'borrowed', amount: 500000, outstanding: 500000, date: '2026-11-18', note: 'bike repair' }),
    ]);
    // Both sides see what the loan was for; the note on the person and what the owner calls them stay private.
    expect(JSON.stringify(after)).not.toMatch(/private note|Aarav from work/);

    expect((await get(owner, '/api/sharing')).body.links).toEqual([expect.objectContaining({ personId: person.id, status: 'accepted' })]);
  });

  it('refuses inviting yourself or someone else’s person', async () => {
    expect((await post(owner, '/api/sharing/links', { personId: person.id, email: owner.email })).status).toBe(400);
    expect((await post(stranger, '/api/sharing/links', { personId: person.id, email: friend.email })).status).toBe(404);
  });

  it('records a repayment in the owner’s ledger when the owner confirms', async () => {
    await link();
    const sent = await post(friend, '/api/sharing/requests', { loanId: loan.id, amount: 200000, date: '2026-12-08', note: 'via eSewa' });
    expect(sent.status).toBe(201);
    expect((await post(friend, '/api/sharing/requests', { loanId: loan.id, amount: 1000, date: '2026-12-08' })).status).toBe(409);

    const incoming = (await get(owner, '/api/sharing')).body.incoming;
    expect(incoming).toEqual([
      expect.objectContaining({ id: sent.body.request.id, amount: 200000, note: 'via eSewa', from: { name: 'Aarav' }, personName: 'Aarav from work' }),
    ]);

    expect((await post(friend, `/api/sharing/requests/${sent.body.request.id}/confirm`)).status).toBe(404);
    const confirmed = await post(owner, `/api/sharing/requests/${sent.body.request.id}/confirm`);
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.repayment).toMatchObject({ loanId: loan.id, amount: 200000, date: '2026-12-08', note: 'Confirmed with Aarav · via eSewa' });
    expect((await post(owner, `/api/sharing/requests/${sent.body.request.id}/confirm`)).status).toBe(409);

    const reps = (await get(owner, `/api/loans/${loan.id}/repayments`)).body.data;
    expect(reps.map((r) => r.amount)).toEqual([200000]);
    const view = (await get(friend, '/api/sharing')).body.shared[0].loans[0];
    expect(view).toMatchObject({ outstanding: 300000, repaid: 200000, repayments: [{ amount: 200000, date: '2026-12-08' }] });
    expect(view.requests[0]).toMatchObject({ status: 'accepted' });
  });

  it('lets the owner decline and the friend cancel', async () => {
    await link();
    const first = (await post(friend, '/api/sharing/requests', { loanId: loan.id, amount: 1000, date: '2026-12-08' })).body.request;
    expect((await post(owner, `/api/sharing/requests/${first.id}/decline`)).status).toBe(200);
    expect((await get(owner, `/api/loans/${loan.id}/repayments`)).body.data).toEqual([]);

    const second = (await post(friend, '/api/sharing/requests', { loanId: loan.id, amount: 1000, date: '2026-12-08' })).body.request;
    expect((await del(friend, `/api/sharing/requests/${second.id}`)).status).toBe(204);
    expect((await post(owner, `/api/sharing/requests/${second.id}/confirm`)).status).toBe(409);

    const requests = (await get(friend, '/api/sharing')).body.shared[0].loans[0].requests.map((r) => r.status);
    expect(requests).toEqual(['cancelled', 'declined']);
  });

  it('checks the amount and who is asking', async () => {
    await link();
    expect((await post(friend, '/api/sharing/requests', { loanId: loan.id, amount: 500001, date: '2026-12-08' })).status).toBe(400);
    expect((await post(stranger, '/api/sharing/requests', { loanId: loan.id, amount: 100, date: '2026-12-08' })).status).toBe(404);

    // The owner records the full amount themselves; a late request can no longer be confirmed.
    const req = (await post(friend, '/api/sharing/requests', { loanId: loan.id, amount: 100000, date: '2026-12-08' })).body.request;
    await post(owner, `/api/loans/${loan.id}/repayments`, { amount: 500000, date: '2026-12-08' });
    const late = await post(owner, `/api/sharing/requests/${req.id}/confirm`);
    expect(late.status).toBe(409);
    expect(late.body.error.code).toBe('CANNOT_RECORD');
    expect((await post(friend, '/api/sharing/requests', { loanId: loan.id, amount: 100, date: '2026-12-08' })).status).toBe(409);
  });

  it('stops sharing when either side removes the link', async () => {
    const l = await link();
    await post(friend, '/api/sharing/requests', { loanId: loan.id, amount: 1000, date: '2026-12-08' });
    expect((await del(stranger, `/api/sharing/links/${l.id}`)).status).toBe(404);
    expect((await del(friend, `/api/sharing/links/${l.id}`)).status).toBe(204);
    expect((await get(friend, '/api/sharing')).body.shared).toEqual([]);
    expect((await get(owner, '/api/sharing')).body.incoming).toEqual([]);
    expect((await post(friend, '/api/sharing/requests', { loanId: loan.id, amount: 1000, date: '2026-12-08' })).status).toBe(404);
  });
});
