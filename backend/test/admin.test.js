import { afterAll, describe, expect, it } from 'vitest';
import { api, createUser, firstCategory, op, uuid } from './helpers.js';
import { prisma } from '../src/lib/prisma.js';

/** A fresh account with the admin role. */
async function createAdmin() {
  const user = await createUser({ name: 'Admin' });
  await prisma.user.update({ where: { id: user.user.id }, data: { role: 'admin' } });
  return user;
}

async function addExpense(user, amount = 12345) {
  const category = await firstCategory(user);
  const res = await api()
    .post('/api/transactions')
    .set(user.auth)
    .send({ id: uuid(), type: 'expense', amount, categoryId: category.id, date: '2026-12-01', description: 'Secret lunch' });
  expect(res.status).toBe(201);
}

afterAll(async () => {
  // Other test files register users while sign-ups must stay open.
  await prisma.appSetting.deleteMany({});
});

describe('admin access', () => {
  it('rejects anonymous callers and regular users', async () => {
    expect((await api().get('/api/admin/overview')).status).toBe(401);
    const user = await createUser();
    const res = await api().get('/api/admin/overview').set(user.auth);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ADMIN_ONLY');
  });

  it('reports the role in the profile', async () => {
    const admin = await createAdmin();
    const me = await api().get('/api/auth/me').set(admin.auth);
    expect(me.body.user.role).toBe('admin');
    const user = await createUser();
    expect((await api().get('/api/auth/me').set(user.auth)).body.user.role).toBe('user');
  });

  it('applies a role change on the next request, without a new token', async () => {
    const user = await createUser();
    expect((await api().get('/api/admin/overview').set(user.auth)).status).toBe(403);
    await prisma.user.update({ where: { id: user.user.id }, data: { role: 'admin' } });
    expect((await api().get('/api/admin/overview').set(user.auth)).status).toBe(200);
  });
});

describe('admin accounts have no ledger', () => {
  it('refuses every ledger route but keeps the account routes', async () => {
    const admin = await createAdmin();
    for (const [method, url] of [
      ['get', '/api/transactions'],
      ['get', '/api/categories'],
      ['get', '/api/sync/pull'],
      ['get', '/api/dashboard/summary'],
      ['get', '/api/sharing'],
    ]) {
      const res = await api()[method](url).set(admin.auth);
      expect(res.status, url).toBe(403);
      expect(res.body.error.code).toBe('ADMIN_ACCOUNT');
    }
    const push = await api().post('/api/sync/push').set(admin.auth).send({ ops: [op('people', 'upsert', uuid(), { name: 'X' })] });
    expect(push.status).toBe(403);
    const convert = await api().post('/api/auth/me/convert-currency').set(admin.auth).send({ currency: 'USD', rate: 0.0075 });
    expect(convert.status).toBe(403);

    expect((await api().get('/api/auth/me').set(admin.auth)).status).toBe(200);
    expect((await api().patch('/api/auth/me').set(admin.auth).send({ name: 'Renamed admin' })).status).toBe(200);
  });

  it('creates admin accounts without a ledger and gives one on demotion', async () => {
    const admin = await createAdmin();
    const email = `staff-${uuid()}@test.dev`;
    const res = await api().post('/api/admin/users').set(admin.auth).send({ name: 'Staff', email, role: 'admin' });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('admin');
    expect(await prisma.category.count({ where: { userId: res.body.user.id } })).toBe(0);

    await api().patch(`/api/admin/users/${res.body.user.id}`).set(admin.auth).send({ role: 'user' });
    expect(await prisma.category.count({ where: { userId: res.body.user.id } })).toBeGreaterThan(0);
  });

  it("hides a promoted user's ledger and gives it back on demotion", async () => {
    const admin = await createAdmin();
    const user = await createUser();
    await addExpense(user);
    await api().patch(`/api/admin/users/${user.user.id}`).set(admin.auth).send({ role: 'admin' });
    expect((await api().get('/api/transactions').set(user.auth)).status).toBe(403);
    await api().patch(`/api/admin/users/${user.user.id}`).set(admin.auth).send({ role: 'user' });
    const back = await api().get('/api/transactions').set(user.auth);
    expect(back.body.data).toHaveLength(1);
  });
});

describe('admin overview', () => {
  it('returns counts and series without any financial details', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    await addExpense(user);

    const res = await api().get('/api/admin/overview').set(admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.users.total).toBeGreaterThanOrEqual(2);
    expect(res.body.users.admins).toBeGreaterThanOrEqual(1);
    expect(res.body.records.transactions).toBeGreaterThanOrEqual(1);
    expect(res.body.signups).toHaveLength(30);
    expect(res.body.logins).toHaveLength(30);
    expect(res.body.signups.at(-1).count).toBeGreaterThanOrEqual(1);
    // Admins are not counted as users.
    expect(res.body.users.total).toBe(await prisma.user.count({ where: { role: 'user' } }));
    expect(res.body.recentUsers.every((u) => u.role === 'user')).toBe(true);
    expect(res.body.attention).toEqual({ failedLogins24h: expect.any(Number), staleInvites: expect.any(Number) });

    const text = JSON.stringify(res.body);
    expect(text).not.toContain('Secret lunch');
    expect(text).not.toContain('passwordHash');
  });
});

describe('admin users', () => {
  it('lists, searches and filters accounts with record counts', async () => {
    const admin = await createAdmin();
    const user = await createUser({ name: `Findable ${uuid().slice(0, 8)}` });
    await addExpense(user);

    const res = await api().get('/api/admin/users').query({ q: user.email }).set(admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(1);
    expect(res.body.data[0]).toMatchObject({ id: user.user.id, email: user.email, role: 'user', disabledAt: null });
    expect(res.body.data[0].counts.transactions).toBe(1);

    const byName = await api().get('/api/admin/users').query({ q: user.user.name.toUpperCase() }).set(admin.auth);
    expect(byName.body.data.map((u) => u.id)).toContain(user.user.id);

    const admins = await api().get('/api/admin/users').query({ role: 'admin', limit: 200 }).set(admin.auth);
    expect(admins.body.data.every((u) => u.role === 'admin')).toBe(true);

    const bad = await api().get('/api/admin/users').query({ sort: 'salary' }).set(admin.auth);
    expect(bad.status).toBe(400);
  });

  it('shows one account with sessions, sync health and history, but no ledger contents', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    await addExpense(user);
    await api()
      .post('/api/sync/push')
      .set(user.auth)
      .send({ ops: [op('repayments', 'upsert', uuid(), { loanId: uuid(), amount: 100, date: '2026-12-01' })] });

    const res = await api().get(`/api/admin/users/${user.user.id}`).set(admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(user.email);
    expect(res.body.counts.transactions).toBe(1);
    expect(res.body.sessions).toHaveLength(1);
    expect(res.body.sync.last30d.rejected).toBe(1);
    expect(res.body.sync.recentRejected[0].entity).toBe('repayments');
    expect(res.body.activity.map((a) => a.action)).toContain('auth.register');
    expect(JSON.stringify(res.body)).not.toContain('Secret lunch');

    expect((await api().get(`/api/admin/users/${uuid()}`).set(admin.auth)).status).toBe(404);
    expect((await api().get('/api/admin/users/not-a-uuid').set(admin.auth)).status).toBe(404);
  });

  it('creates an account with a one-time password and seeded categories', async () => {
    const admin = await createAdmin();
    const email = `made-${uuid()}@test.dev`;
    const res = await api().post('/api/admin/users').set(admin.auth).send({ name: 'Made By Admin', email, currency: 'USD' });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email, role: 'user', currency: 'USD' });
    expect(res.body.temporaryPassword).toHaveLength(12);

    const login = await api().post('/api/auth/login').send({ email, password: res.body.temporaryPassword });
    expect(login.status).toBe(200);
    const cats = await api().get('/api/categories').set('Authorization', `Bearer ${login.body.accessToken}`);
    expect(cats.body.data.length).toBeGreaterThan(0);

    const dup = await api().post('/api/admin/users').set(admin.auth).send({ name: 'Again', email });
    expect(dup.status).toBe(409);
  });

  it('edits name, email and role, but not its own role', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const newEmail = `renamed-${uuid()}@test.dev`;

    const res = await api().patch(`/api/admin/users/${user.user.id}`).set(admin.auth).send({ name: 'Renamed', email: newEmail.toUpperCase() });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ name: 'Renamed', email: newEmail });

    const taken = await api().patch(`/api/admin/users/${user.user.id}`).set(admin.auth).send({ email: admin.email });
    expect(taken.status).toBe(409);

    const promote = await api().patch(`/api/admin/users/${user.user.id}`).set(admin.auth).send({ role: 'admin' });
    expect(promote.body.user.role).toBe('admin');

    const self = await api().patch(`/api/admin/users/${admin.user.id}`).set(admin.auth).send({ role: 'user' });
    expect(self.status).toBe(403);
    expect(self.body.error.code).toBe('SELF_ACTION');

    const demote = await api().patch(`/api/admin/users/${user.user.id}`).set(admin.auth).send({ role: 'user' });
    expect(demote.body.user.role).toBe('user');
  });

  it('disables an account: sessions end, sign-in is refused, then re-enables it', async () => {
    const admin = await createAdmin();
    const user = await createUser();

    const res = await api().post(`/api/admin/users/${user.user.id}/disable`).set(admin.auth).send({ reason: 'Spam' });
    expect(res.status).toBe(200);
    expect(res.body.user.disabledAt).toBeTruthy();
    expect(res.body.user.disabledReason).toBe('Spam');

    const call = await api().get('/api/transactions').set(user.auth);
    expect(call.status).toBe(401);
    expect(call.body.error.code).toBe('ACCOUNT_DISABLED');
    expect((await api().post('/api/auth/refresh').send({ refreshToken: user.refreshToken })).status).toBe(401);

    const wrong = await api().post('/api/auth/login').send({ email: user.email, password: 'wrong-password' });
    expect(wrong.status).toBe(401); // a disabled account is not revealed without the password
    const login = await api().post('/api/auth/login').send({ email: user.email, password: user.password });
    expect(login.status).toBe(403);
    expect(login.body.error.code).toBe('ACCOUNT_DISABLED');

    const enabled = await api().post(`/api/admin/users/${user.user.id}/enable`).set(admin.auth);
    expect(enabled.body.user.disabledAt).toBeNull();
    expect((await api().post('/api/auth/login').send({ email: user.email, password: user.password })).status).toBe(200);
  });

  it('will not disable or delete itself or another admin', async () => {
    const admin = await createAdmin();
    const other = await createAdmin();
    expect((await api().post(`/api/admin/users/${admin.user.id}/disable`).set(admin.auth).send({})).status).toBe(403);
    const res = await api().post(`/api/admin/users/${other.user.id}/disable`).set(admin.auth).send({});
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('IS_ADMIN');
    expect((await api().delete(`/api/admin/users/${other.user.id}`).set(admin.auth).send({ confirmEmail: other.email })).status).toBe(409);
  });

  it('signs a user out of every device, or of one session', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    await api().post('/api/auth/login').send({ email: user.email, password: user.password });

    const detail = await api().get(`/api/admin/users/${user.user.id}`).set(admin.auth);
    expect(detail.body.sessions).toHaveLength(2);
    const one = await api().delete(`/api/admin/users/${user.user.id}/sessions/${detail.body.sessions[0].id}`).set(admin.auth);
    expect(one.body.revoked).toBe(1);
    expect((await api().delete(`/api/admin/users/${user.user.id}/sessions/${detail.body.sessions[0].id}`).set(admin.auth)).status).toBe(404);

    const all = await api().post(`/api/admin/users/${user.user.id}/sign-out`).set(admin.auth);
    expect(all.body.revoked).toBe(1);
    expect((await api().post('/api/auth/refresh').send({ refreshToken: user.refreshToken })).status).toBe(401);
  });

  it('resets a password to a one-time password', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const res = await api().post(`/api/admin/users/${user.user.id}/reset-password`).set(admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.temporaryPassword).toMatch(/^[a-zA-Z0-9]{12}$/);

    expect((await api().post('/api/auth/login').send({ email: user.email, password: user.password })).status).toBe(401);
    expect((await api().post('/api/auth/login').send({ email: user.email, password: res.body.temporaryPassword })).status).toBe(200);
    expect((await api().post('/api/auth/refresh').send({ refreshToken: user.refreshToken })).status).toBe(401);

    const entry = await prisma.auditLog.findFirst({ where: { action: 'admin.user.password_reset', targetUserId: user.user.id } });
    expect(JSON.stringify(entry)).not.toContain(res.body.temporaryPassword);
  });

  it('deletes an account and its data only when the email is typed', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    await addExpense(user);

    const wrong = await api().delete(`/api/admin/users/${user.user.id}`).set(admin.auth).send({ confirmEmail: 'nope@test.dev' });
    expect(wrong.status).toBe(400);

    const res = await api().delete(`/api/admin/users/${user.user.id}`).set(admin.auth).send({ confirmEmail: user.email.toUpperCase() });
    expect(res.status).toBe(204);
    expect(await prisma.user.findUnique({ where: { id: user.user.id } })).toBeNull();
    expect(await prisma.transaction.count({ where: { userId: user.user.id } })).toBe(0);

    const entry = await prisma.auditLog.findFirst({ where: { action: 'admin.user.delete', targetUserId: user.user.id } });
    expect(entry.targetEmail).toBe(user.email);
    expect(entry.actorId).toBe(admin.user.id);
  });
});

describe('admin audit log', () => {
  it('records sign-ins, failures and admin actions, and filters them', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    await api().post('/api/auth/login').send({ email: user.email, password: 'wrong-password' });
    await api().post(`/api/admin/users/${user.user.id}/sign-out`).set(admin.auth);

    const res = await api().get('/api/admin/audit').query({ userId: user.user.id }).set(admin.auth);
    expect(res.status).toBe(200);
    const actions = res.body.data.map((a) => a.action);
    expect(actions).toEqual(expect.arrayContaining(['auth.register', 'admin.user.sign_out']));

    const failed = await api().get('/api/admin/audit').query({ action: 'auth.login_failed', q: user.email }).set(admin.auth);
    expect(failed.body.total).toBe(1);
    expect(failed.body.data[0].details).toEqual({ reason: 'credentials' });
    expect(res.body.actions.map((a) => a.action)).toContain('auth.register');
  });
});

describe('admin sync health and system', () => {
  it('summarises sync results and the most common errors', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    await api()
      .post('/api/sync/push')
      .set(user.auth)
      .send({ ops: [op('repayments', 'upsert', uuid(), { loanId: uuid(), amount: 100, date: '2026-12-01' })] });

    const res = await api().get('/api/admin/sync').query({ days: 1 }).set(admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.totals.rejected).toBeGreaterThanOrEqual(1);
    expect(res.body.daily).toHaveLength(14);
    expect(res.body.topErrors.length).toBeGreaterThan(0);
    expect(res.body.recentRejected.some((r) => r.user.email === user.email)).toBe(true);
    expect((await api().get('/api/admin/sync').query({ days: 365 }).set(admin.auth)).status).toBe(400);
  });

  it('reports database, runtime and housekeeping figures', async () => {
    const admin = await createAdmin();
    const res = await api().get('/api/admin/system').set(admin.auth);
    expect(res.status).toBe(200);
    expect(res.body.database.ok).toBe(true);
    expect(res.body.tables.users).toBeGreaterThan(0);
    expect(res.body.app.node).toBe(process.version);
    expect(res.body.housekeeping['prune-sync-log'].days).toBe(60);
    expect(JSON.stringify(res.body)).not.toContain(process.env.JWT_SECRET);
  });

  it('runs housekeeping tasks and records them', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    // An old tombstone, and an old tombstone with a live child that must stay.
    const category = await firstCategory(user);
    const old = new Date(Date.now() - 400 * 86_400_000);
    const gone = uuid();
    await prisma.transaction.create({
      data: { id: gone, userId: user.user.id, type: 'expense', amount: 1n, categoryId: category.id, date: old, clientUpdatedAt: old, deletedAt: old },
    });
    const personId = uuid();
    await prisma.person.create({ data: { id: personId, userId: user.user.id, name: 'Kept', clientUpdatedAt: old, deletedAt: old } });
    await prisma.loan.create({ data: { id: uuid(), userId: user.user.id, personId, direction: 'lent', amount: 1n, date: old, clientUpdatedAt: old } });

    const res = await api().post('/api/admin/maintenance').set(admin.auth).send({ task: 'purge-tombstones', days: 365 });
    expect(res.status).toBe(200);
    expect(res.body.removed).toBeGreaterThanOrEqual(1);
    expect(await prisma.transaction.findUnique({ where: { id: gone } })).toBeNull();
    expect(await prisma.person.findUnique({ where: { id: personId } })).not.toBeNull();

    for (const task of ['prune-tokens', 'prune-sync-log', 'prune-invites', 'prune-audit']) {
      const r = await api().post('/api/admin/maintenance').set(admin.auth).send({ task });
      expect(r.status).toBe(200);
    }
    expect((await api().post('/api/admin/maintenance').set(admin.auth).send({ task: 'prune-audit', days: 1 })).status).toBe(400);
    expect((await api().post('/api/admin/maintenance').set(admin.auth).send({ task: 'drop-tables' })).status).toBe(400);
    expect(await prisma.auditLog.count({ where: { action: 'admin.maintenance', actorId: admin.user.id } })).toBe(5);
  });
});

describe('admin settings', () => {
  it('closes and reopens sign-ups and publishes an announcement', async () => {
    const admin = await createAdmin();
    const closed = await api().patch('/api/admin/settings').set(admin.auth).send({ registrationOpen: false, announcement: 'Maintenance on Friday', announcementTone: 'warn' });
    expect(closed.status).toBe(200);
    expect(closed.body.settings.registrationOpen).toBe(false);

    const status = await api().get('/api/app/status');
    expect(status.body).toEqual({ registrationOpen: false, announcement: { text: 'Maintenance on Friday', tone: 'warn' } });

    const signup = await api().post('/api/auth/register').send({ name: 'Late', email: `late-${uuid()}@test.dev`, password: 'password123' });
    expect(signup.status).toBe(403);
    expect(signup.body.error.code).toBe('REGISTRATION_CLOSED');

    // Admins can still create accounts while sign-ups are closed.
    const made = await api().post('/api/admin/users').set(admin.auth).send({ name: 'Invited', email: `invited-${uuid()}@test.dev` });
    expect(made.status).toBe(201);

    await api().patch('/api/admin/settings').set(admin.auth).send({ registrationOpen: true, announcement: '' });
    expect((await api().get('/api/app/status')).body).toEqual({ registrationOpen: true, announcement: null });
    expect((await api().get('/api/admin/settings').set(admin.auth)).body.settings.registrationOpen).toBe(true);
  });
});

describe('change password', () => {
  it('needs the current password and signs out other devices', async () => {
    const user = await createUser();
    const other = await api().post('/api/auth/login').send({ email: user.email, password: user.password });

    const wrong = await api().post('/api/auth/me/password').set(user.auth).send({ currentPassword: 'nope-nope', newPassword: 'brand-new-pass' });
    expect(wrong.status).toBe(400);

    const res = await api().post('/api/auth/me/password').set(user.auth).send({ currentPassword: user.password, newPassword: 'brand-new-pass' });
    expect(res.status).toBe(200);
    expect(res.body.refreshToken).toBeTruthy();
    expect((await api().post('/api/auth/refresh').send({ refreshToken: other.body.refreshToken })).status).toBe(401);
    expect((await api().post('/api/auth/refresh').send({ refreshToken: res.body.refreshToken })).status).toBe(200);
    expect((await api().post('/api/auth/login').send({ email: user.email, password: 'brand-new-pass' })).status).toBe(200);
  });
});

describe('admin insights', () => {
  it('reports growth, activation, adoption, habits and retention as counts only', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    await addExpense(user, 98765);

    const res = await api().get('/api/admin/insights').query({ days: 30, tz: 'Asia/Kathmandu' }).set(admin.auth);
    expect(res.status).toBe(200);
    const d = res.body;
    expect(d.unit).toBe('day');
    expect(d.series.length).toBeGreaterThanOrEqual(30);
    expect(d.series.at(-1).totalUsers).toBe(d.totals.users);
    expect(d.totals.users).toBe(await prisma.user.count({ where: { role: 'user' } }));
    expect(d.totals.signups.now).toBeGreaterThanOrEqual(1);
    expect(d.totals.entries.now).toBeGreaterThanOrEqual(1);
    expect(d.funnel.signedUp).toBeGreaterThanOrEqual(d.funnel.firstEntry);
    expect(d.funnel.firstEntry).toBeGreaterThanOrEqual(1);
    expect(d.adoption.features.find((f) => f.key === 'entries').users).toBeGreaterThanOrEqual(1);
    expect(d.habits.heatmap).toHaveLength(7);
    expect(d.habits.heatmap[0]).toHaveLength(24);
    expect(d.habits.heatmap.flat().reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(1);
    expect(d.habits.paymentMethods.length).toBeGreaterThan(0);
    expect(d.cohorts).toHaveLength(8);
    expect(d.cohorts.at(-1).weeks[0]).toBeGreaterThanOrEqual(1);
    expect(d.cohorts.at(-1).weeks[1]).toBeNull(); // next week has not happened
    expect(d.loans).toMatchObject({ total: expect.any(Number), overdue: expect.any(Number) });

    const text = JSON.stringify(d);
    expect(text).not.toContain('98765');
    expect(text).not.toContain('Secret lunch');
    expect(text).not.toContain(user.email);
  });

  it('groups a custom category instead of naming it', async () => {
    const admin = await createAdmin();
    const user = await createUser();
    const categoryId = uuid();
    await api().post('/api/categories').set(user.auth).send({ id: categoryId, name: 'Gifts for Sita', type: 'expense' });
    await api()
      .post('/api/transactions')
      .set(user.auth)
      .send({ id: uuid(), type: 'expense', amount: 500, categoryId, date: '2026-12-01' });
    const res = await api().get('/api/admin/insights').set(admin.auth);
    expect(JSON.stringify(res.body)).not.toContain('Gifts for Sita');
    expect(res.body.habits.categories.map((c) => c.name)).toContain('Custom categories');
  });

  it('uses weekly buckets for a year and validates the input', async () => {
    const admin = await createAdmin();
    const year = await api().get('/api/admin/insights').query({ days: 365 }).set(admin.auth);
    expect(year.body.unit).toBe('week');
    expect(year.body.series.length).toBeGreaterThanOrEqual(52);
    expect((await api().get('/api/admin/insights').query({ days: 45 }).set(admin.auth)).status).toBe(400);
    expect((await api().get('/api/admin/insights').query({ tz: 'Mars/Olympus' }).set(admin.auth)).status).toBe(400);
    const user = await createUser();
    expect((await api().get('/api/admin/insights').set(user.auth)).status).toBe(403);
  });
});
