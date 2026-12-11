/**
 * Admin panel: account management, usage figures, sync health, system
 * status and housekeeping.
 *
 * Privacy rule: admins see accounts, counts and technical health only.
 * Nothing here returns amounts, descriptions, notes or the people in anyone's
 * ledger. Every change is written to the audit log.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma.js';
import { config } from '../config.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { audit } from './audit.service.js';
import { pruneAuditLog } from './audit.service.js';
import { pruneRefreshTokens, register, revokeSessions, seedDefaultCategories } from './auth.service.js';
import { pruneSyncLog } from './sync.service.js';
import { getSettings, updateSettings } from './settings.service.js';

const DAY = 86_400_000;
const ago = (days) => new Date(Date.now() - days * DAY);
const iso = (d) => (d ? d.toISOString() : null);

const APP_VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version;
  } catch {
    return 'unknown';
  }
})();

const LIVE = { where: { deletedAt: null } };
const LIVE_COUNTS = {
  transactions: LIVE,
  people: LIVE,
  loans: LIVE,
  repayments: LIVE,
  categories: LIVE,
};

function adminUser(u) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    currency: u.currency,
    role: u.role,
    createdAt: iso(u.createdAt),
    updatedAt: iso(u.updatedAt),
    disabledAt: iso(u.disabledAt),
    disabledReason: u.disabledReason ?? null,
    lastLoginAt: iso(u.lastLoginAt),
    lastSeenAt: iso(u.lastSeenAt),
    passwordChangedAt: iso(u.passwordChangedAt),
    ...(u._count ? { counts: { ...u._count } } : {}),
  };
}

/** Fill a { 'YYYY-MM-DD': n } map into a continuous daily series ending today (UTC). */
function dailySeries(rows, days, key = 'n') {
  const map = new Map(rows.map((r) => [r.day, Number(r[key])]));
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(Date.now() - i * DAY).toISOString().slice(0, 10);
    out.push({ day, count: map.get(day) ?? 0 });
  }
  return out;
}

async function findUser(id) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw notFound('No account with this id');
  return user;
}

const actorOf = (req) => ({ id: req.user.id, email: req.user.email });

// ------------------------------------------------------------------ overview

export async function overview() {
  const now = new Date();
  const since30 = ago(29);
  since30.setUTCHours(0, 0, 0, 0);

  const member = { role: 'user' };
  const [
    total,
    admins,
    disabled,
    new7,
    new30,
    active1,
    active7,
    active30,
    transactions,
    people,
    loans,
    repayments,
    linksAccepted,
    linksPending,
    settlementsPending,
    activeSessions,
    sync24,
    signupRows,
    loginRows,
    currencies,
    recent,
    failedLogins24h,
    staleInvites,
  ] = await Promise.all([
    prisma.user.count({ where: member }),
    prisma.user.count({ where: { role: 'admin' } }),
    prisma.user.count({ where: { ...member, disabledAt: { not: null } } }),
    prisma.user.count({ where: { ...member, createdAt: { gte: ago(7) } } }),
    prisma.user.count({ where: { ...member, createdAt: { gte: ago(30) } } }),
    prisma.user.count({ where: { ...member, lastSeenAt: { gte: ago(1) } } }),
    prisma.user.count({ where: { ...member, lastSeenAt: { gte: ago(7) } } }),
    prisma.user.count({ where: { ...member, lastSeenAt: { gte: ago(30) } } }),
    prisma.transaction.count(LIVE),
    prisma.person.count(LIVE),
    prisma.loan.count(LIVE),
    prisma.repayment.count(LIVE),
    prisma.personLink.count({ where: { status: 'accepted' } }),
    prisma.personLink.count({ where: { status: 'pending' } }),
    prisma.settlementRequest.count({ where: { status: 'pending' } }),
    prisma.refreshToken.count({ where: { revokedAt: null, expiresAt: { gt: now }, user: member } }),
    prisma.syncOperation.groupBy({ by: ['result'], where: { processedAt: { gte: ago(1) } }, _count: { _all: true } }),
    prisma.$queryRaw`SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, count(*)::int AS n
      FROM "User" WHERE role = 'user' AND "createdAt" >= ${since30} GROUP BY 1`,
    prisma.$queryRaw`SELECT to_char(date_trunc('day', "createdAt"), 'YYYY-MM-DD') AS day, count(DISTINCT "actorId")::int AS n
      FROM "AuditLog" WHERE action = 'auth.login' AND "createdAt" >= ${since30}
        AND "actorId" IN (SELECT id FROM "User" WHERE role = 'user') GROUP BY 1`,
    prisma.user.groupBy({ by: ['currency'], where: member, _count: { _all: true }, orderBy: { _count: { currency: 'desc' } } }),
    prisma.user.findMany({ where: member, orderBy: { createdAt: 'desc' }, take: 6 }),
    prisma.auditLog.count({ where: { action: 'auth.login_failed', createdAt: { gte: ago(1) } } }),
    prisma.personLink.count({ where: { status: 'pending', createdAt: { lt: ago(MAINTENANCE_DEFAULTS['prune-invites']) } } }),
  ]);

  const syncByResult = Object.fromEntries(sync24.map((r) => [r.result, r._count._all]));
  return {
    users: { total, admins, disabled, new7, new30, active1, active7, active30 },
    records: { transactions, people, loans, repayments },
    sharing: { linksAccepted, linksPending, settlementsPending },
    sessions: { active: activeSessions },
    sync24h: {
      applied: syncByResult.applied ?? 0,
      stale: syncByResult.stale ?? 0,
      rejected: syncByResult.rejected ?? 0,
      total: sync24.reduce((n, r) => n + r._count._all, 0),
    },
    signups: dailySeries(signupRows, 30),
    logins: dailySeries(loginRows, 30),
    currencies: currencies.map((c) => ({ currency: c.currency, users: c._count._all })),
    recentUsers: recent.map(adminUser),
    attention: { failedLogins24h, staleInvites },
  };
}

// ------------------------------------------------------------------ users

const SORTS = {
  newest: [{ createdAt: 'desc' }],
  oldest: [{ createdAt: 'asc' }],
  seen: [{ lastSeenAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
  name: [{ name: 'asc' }],
  email: [{ email: 'asc' }],
};

export async function listUsers({ q, status, role, sort, limit, offset }) {
  const where = {};
  if (q) where.OR = [{ email: { contains: q, mode: 'insensitive' } }, { name: { contains: q, mode: 'insensitive' } }];
  if (status === 'active') where.disabledAt = null;
  if (status === 'disabled') where.disabledAt = { not: null };
  if (role) where.role = role;

  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where,
      orderBy: SORTS[sort] || SORTS.newest,
      take: limit,
      skip: offset,
      include: { _count: { select: { transactions: LIVE, loans: LIVE, people: LIVE } } },
    }),
    prisma.user.count({ where }),
  ]);
  return { data: rows.map(adminUser), total, limit, offset };
}

export async function getUser(id) {
  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          ...LIVE_COUNTS,
          ownedLinks: true,
          receivedLinks: true,
        },
      },
    },
  });
  if (!user) throw notFound('No account with this id');

  const [tombstones, sessions, syncRows, lastSync, rejected, pendingRequests, history] = await Promise.all([
    Promise.all(
      ['transaction', 'person', 'loan', 'repayment', 'category'].map((m) =>
        prisma[m].count({ where: { userId: id, deletedAt: { not: null } } }),
      ),
    ).then((counts) => counts.reduce((a, b) => a + b, 0)),
    prisma.refreshToken.findMany({
      where: { userId: id, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, createdAt: true, expiresAt: true, userAgent: true },
    }),
    prisma.syncOperation.groupBy({ by: ['result'], where: { userId: id, processedAt: { gte: ago(30) } }, _count: { _all: true } }),
    prisma.syncOperation.findFirst({ where: { userId: id }, orderBy: { processedAt: 'desc' }, select: { processedAt: true } }),
    prisma.syncOperation.findMany({
      where: { userId: id, result: 'rejected' },
      orderBy: { processedAt: 'desc' },
      take: 10,
      select: { opId: true, entity: true, action: true, error: true, processedAt: true },
    }),
    prisma.settlementRequest.count({ where: { OR: [{ toUserId: id }, { fromUserId: id }], status: 'pending' } }),
    prisma.auditLog.findMany({
      where: { OR: [{ targetUserId: id }, { actorId: id }] },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ]);

  const sync = Object.fromEntries(syncRows.map((r) => [r.result, r._count._all]));
  return {
    user: adminUser(user),
    counts: { ...user._count, tombstones, pendingSettlements: pendingRequests },
    sessions: sessions.map((s) => ({ id: s.id, createdAt: iso(s.createdAt), expiresAt: iso(s.expiresAt), userAgent: s.userAgent })),
    sync: {
      lastSyncAt: iso(lastSync?.processedAt),
      last30d: { applied: sync.applied ?? 0, stale: sync.stale ?? 0, rejected: sync.rejected ?? 0 },
      recentRejected: rejected.map((r) => ({ ...r, processedAt: iso(r.processedAt) })),
    },
    activity: history.map(serializeAudit),
  };
}

async function assertAnotherAdmin(excludingId) {
  const others = await prisma.user.count({ where: { role: 'admin', disabledAt: null, id: { not: excludingId } } });
  if (others === 0) throw conflict('SpendWise needs at least one active admin', 'LAST_ADMIN');
}

export async function createUser(req, { name, email, currency, role, password }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw conflict('An account with this email already exists', 'EMAIL_TAKEN');
  const temporaryPassword = password ? null : generatePassword();
  const { user } = await register({ name, email, currency, role: role || 'user', password: password || temporaryPassword });
  // register() issues a session we do not need: the admin is not signing in as this user.
  await revokeSessions(user.id);
  const row = await prisma.user.findUnique({ where: { id: user.id } });
  await audit({ actor: actorOf(req), action: 'admin.user.create', target: row, details: { role: row.role }, ip: req.ip });
  return { user: adminUser(row), temporaryPassword };
}

export async function updateUser(req, id, changes) {
  const user = await findUser(id);
  const data = {};
  if (changes.name !== undefined && changes.name !== user.name) data.name = changes.name;
  if (changes.email !== undefined && changes.email !== user.email) {
    const taken = await prisma.user.findUnique({ where: { email: changes.email } });
    if (taken) throw conflict('An account with this email already exists', 'EMAIL_TAKEN');
    data.email = changes.email;
  }
  if (changes.role !== undefined && changes.role !== user.role) {
    if (id === req.user.id) throw forbidden('You cannot change your own role', 'SELF_ACTION');
    if (user.role === 'admin') await assertAnotherAdmin(id);
    data.role = changes.role;
  }
  if (!Object.keys(data).length) return { user: adminUser(user) };

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({ where: { id }, data });
    // An account that was always an admin has no categories yet.
    if (data.role === 'user' && (await tx.category.count({ where: { userId: id } })) === 0) await seedDefaultCategories(id, tx);
    return updated;
  });
  const details = { fields: Object.keys(data) };
  if (data.role) details.role = data.role;
  if (data.email) details.previousEmail = user.email;
  await audit({ actor: actorOf(req), action: data.role ? 'admin.user.role' : 'admin.user.update', target: row, details, ip: req.ip });
  return { user: adminUser(row) };
}

export async function disableUser(req, id, { reason }) {
  const user = await findUser(id);
  if (id === req.user.id) throw forbidden('You cannot disable your own account', 'SELF_ACTION');
  if (user.role === 'admin') throw conflict('Remove the admin role before disabling this account', 'IS_ADMIN');
  if (user.disabledAt) return { user: adminUser(user) };
  const row = await prisma.$transaction(async (tx) => {
    await revokeSessions(id, tx);
    return tx.user.update({ where: { id }, data: { disabledAt: new Date(), disabledReason: reason || null } });
  });
  await audit({ actor: actorOf(req), action: 'admin.user.disable', target: row, details: reason ? { reason } : undefined, ip: req.ip });
  return { user: adminUser(row) };
}

export async function enableUser(req, id) {
  const user = await findUser(id);
  if (!user.disabledAt) return { user: adminUser(user) };
  const row = await prisma.user.update({ where: { id }, data: { disabledAt: null, disabledReason: null } });
  await audit({ actor: actorOf(req), action: 'admin.user.enable', target: row, ip: req.ip });
  return { user: adminUser(row) };
}

export async function revokeUserSessions(req, id) {
  const user = await findUser(id);
  const revoked = await revokeSessions(id);
  await audit({ actor: actorOf(req), action: 'admin.user.sign_out', target: user, details: { sessions: revoked }, ip: req.ip });
  return { revoked };
}

export async function revokeOneSession(req, id, sessionId) {
  const user = await findUser(id);
  const { count } = await prisma.refreshToken.updateMany({ where: { id: sessionId, userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
  if (!count) throw notFound('No active session with this id');
  await audit({ actor: actorOf(req), action: 'admin.user.sign_out', target: user, details: { sessions: 1 }, ip: req.ip });
  return { revoked: count };
}

/** Readable one-time password: 12 characters, no look-alikes. */
function generatePassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(12);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

/** Set a temporary password (shown once to the admin) and sign the user out everywhere. */
export async function resetPassword(req, id) {
  const user = await findUser(id);
  if (id === req.user.id) throw forbidden('Change your own password in Settings', 'SELF_ACTION');
  const temporaryPassword = generatePassword();
  const passwordHash = await bcrypt.hash(temporaryPassword, config.bcryptRounds);
  await prisma.$transaction(async (tx) => {
    await revokeSessions(id, tx);
    await tx.user.update({ where: { id }, data: { passwordHash, passwordChangedAt: new Date() } });
  });
  await audit({ actor: actorOf(req), action: 'admin.user.password_reset', target: user, ip: req.ip });
  return { temporaryPassword };
}

/** Permanently delete an account and all of its data. The admin types the email to confirm. */
export async function deleteUser(req, id, { confirmEmail }) {
  const user = await findUser(id);
  if (id === req.user.id) throw forbidden('You cannot delete your own account here', 'SELF_ACTION');
  if (user.role === 'admin') throw conflict('Remove the admin role before deleting this account', 'IS_ADMIN');
  if (confirmEmail !== user.email) throw badRequest('Type the account email exactly to confirm', [{ path: 'confirmEmail', message: 'does not match' }]);
  const counts = await prisma.user.findUnique({ where: { id }, select: { _count: { select: LIVE_COUNTS } } });
  await prisma.user.delete({ where: { id } });
  await audit({ actor: actorOf(req), action: 'admin.user.delete', target: user, details: { records: counts?._count }, ip: req.ip });
}

// ------------------------------------------------------------------ audit log

function serializeAudit(a) {
  return {
    id: a.id,
    action: a.action,
    actorId: a.actorId,
    actorEmail: a.actorEmail,
    targetUserId: a.targetUserId,
    targetEmail: a.targetEmail,
    details: a.details ?? null,
    ip: a.ip,
    createdAt: iso(a.createdAt),
  };
}

export async function listAudit({ action, q, userId, limit, offset }) {
  const where = {};
  if (action) where.action = { startsWith: action };
  if (userId) where.OR = [{ targetUserId: userId }, { actorId: userId }];
  if (q) {
    const text = { contains: q, mode: 'insensitive' };
    where.AND = [{ OR: [{ actorEmail: text }, { targetEmail: text }, { ip: text }] }];
  }
  const [rows, total, actions] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: 'desc' }, take: limit, skip: offset }),
    prisma.auditLog.count({ where }),
    prisma.auditLog.groupBy({ by: ['action'], _count: { _all: true }, orderBy: { action: 'asc' } }),
  ]);
  return {
    data: rows.map(serializeAudit),
    total,
    limit,
    offset,
    actions: actions.map((a) => ({ action: a.action, count: a._count._all })),
  };
}

// ------------------------------------------------------------------ sync health

export async function syncHealth({ days }) {
  const since = ago(days);
  const seriesSince = ago(13);
  seriesSince.setUTCHours(0, 0, 0, 0);

  const [byResult, byEntity, seriesRows, topErrors, recent, worstUsers, lastOp] = await Promise.all([
    prisma.syncOperation.groupBy({ by: ['result'], where: { processedAt: { gte: since } }, _count: { _all: true } }),
    prisma.syncOperation.groupBy({ by: ['entity', 'result'], where: { processedAt: { gte: since } }, _count: { _all: true } }),
    prisma.$queryRaw`SELECT to_char(date_trunc('day', "processedAt"), 'YYYY-MM-DD') AS day, result, count(*)::int AS n
      FROM "SyncOperation" WHERE "processedAt" >= ${seriesSince} GROUP BY 1, 2`,
    prisma.syncOperation.groupBy({
      by: ['error'],
      where: { processedAt: { gte: since }, result: 'rejected' },
      _count: { _all: true },
      orderBy: { _count: { error: 'desc' } },
      take: 10,
    }),
    prisma.syncOperation.findMany({
      where: { processedAt: { gte: since }, result: 'rejected' },
      orderBy: { processedAt: 'desc' },
      take: 25,
      select: { opId: true, entity: true, action: true, error: true, processedAt: true, user: { select: { id: true, email: true } } },
    }),
    prisma.syncOperation.groupBy({
      by: ['userId'],
      where: { processedAt: { gte: since }, result: 'rejected' },
      _count: { _all: true },
      orderBy: { _count: { userId: 'desc' } },
      take: 5,
    }),
    prisma.syncOperation.findFirst({ orderBy: { processedAt: 'desc' }, select: { processedAt: true } }),
  ]);

  const emails = await prisma.user.findMany({ where: { id: { in: worstUsers.map((w) => w.userId) } }, select: { id: true, email: true } });
  const emailOf = Object.fromEntries(emails.map((u) => [u.id, u.email]));
  const totals = Object.fromEntries(byResult.map((r) => [r.result, r._count._all]));

  const entities = {};
  for (const r of byEntity) {
    entities[r.entity] ??= { entity: r.entity, applied: 0, stale: 0, rejected: 0 };
    entities[r.entity][r.result] = r._count._all;
  }

  const series = ['applied', 'stale', 'rejected'].reduce((acc, result) => {
    const rows = seriesRows.filter((r) => r.result === result);
    acc[result] = dailySeries(rows, 14);
    return acc;
  }, {});
  const daily = series.applied.map((d, i) => ({ day: d.day, applied: d.count, stale: series.stale[i].count, rejected: series.rejected[i].count }));

  return {
    days,
    totals: { applied: totals.applied ?? 0, stale: totals.stale ?? 0, rejected: totals.rejected ?? 0 },
    lastOpAt: iso(lastOp?.processedAt),
    byEntity: Object.values(entities),
    daily,
    topErrors: topErrors.map((e) => ({ error: e.error || 'Unknown', count: e._count._all })),
    recentRejected: recent.map((r) => ({ ...r, processedAt: iso(r.processedAt) })),
    usersWithMostRejections: worstUsers.map((w) => ({ userId: w.userId, email: emailOf[w.userId] ?? null, count: w._count._all })),
  };
}

// ------------------------------------------------------------------ system

const TOMBSTONE_MODELS = ['transaction', 'person', 'loan', 'repayment', 'category'];

export async function system() {
  const now = new Date();
  const start = performance.now();
  let database;
  try {
    const [row] = await prisma.$queryRaw`SELECT version() AS version, pg_database_size(current_database())::bigint AS size`;
    database = {
      ok: true,
      latencyMs: Math.round(performance.now() - start),
      version: String(row.version).split(' on ')[0],
      sizeBytes: Number(row.size),
    };
  } catch (err) {
    database = { ok: false, error: err.message };
  }

  const [tables, tombstones, tokens, housekeeping] = await Promise.all([
    Promise.all([
      prisma.user.count(),
      prisma.category.count(),
      prisma.transaction.count(),
      prisma.person.count(),
      prisma.loan.count(),
      prisma.repayment.count(),
      prisma.personLink.count(),
      prisma.settlementRequest.count(),
      prisma.refreshToken.count(),
      prisma.syncOperation.count(),
      prisma.auditLog.count(),
    ]).then(([users, categories, transactions, people, loans, repayments, links, settlements, refreshTokens, syncLog, auditLog]) => ({
      users,
      categories,
      transactions,
      people,
      loans,
      repayments,
      links,
      settlements,
      refreshTokens,
      syncLog,
      auditLog,
    })),
    Promise.all(TOMBSTONE_MODELS.map((m) => prisma[m].count({ where: { deletedAt: { not: null } } }))).then((c) => c.reduce((a, b) => a + b, 0)),
    Promise.all([
      prisma.refreshToken.count({ where: { revokedAt: null, expiresAt: { gt: now } } }),
      prisma.refreshToken.count({ where: { expiresAt: { lte: now } } }),
      prisma.refreshToken.count({ where: { revokedAt: { not: null } } }),
    ]).then(([active, expired, revoked]) => ({ active, expired, revoked })),
    previewHousekeeping(),
  ]);

  const mem = process.memoryUsage();
  return {
    app: { version: APP_VERSION, env: config.env, node: process.version, platform: `${process.platform} ${process.arch}`, uptimeSec: Math.round(process.uptime()) },
    memory: { rssBytes: mem.rss, heapUsedBytes: mem.heapUsed, heapTotalBytes: mem.heapTotal },
    database,
    tables,
    tombstones,
    tokens,
    config: {
      accessTokenTtl: config.accessTokenTtl,
      refreshTokenDays: config.refreshTokenDays,
      authRateLimit: config.authRateLimit,
      apiRateLimit: config.apiRateLimit,
      corsOrigins: config.corsOrigins,
      trustProxy: config.trustProxy,
      serveClient: config.serveClient,
    },
    housekeeping,
    serverTime: now.toISOString(),
  };
}

// ------------------------------------------------------------------ housekeeping

export const MAINTENANCE_DEFAULTS = {
  'prune-tokens': null,
  'prune-sync-log': 60,
  'purge-tombstones': 180,
  'prune-invites': 30,
  'prune-audit': 365,
};

// Tombstones are only removed when nothing live still hangs off them, so a
// purge can never take live data with it through a cascade.
const tombstoneWhere = (cutoff) => ({
  repayment: { deletedAt: { lt: cutoff } },
  loan: { deletedAt: { lt: cutoff }, repayments: { none: { deletedAt: null } } },
  transaction: { deletedAt: { lt: cutoff } },
  person: { deletedAt: { lt: cutoff }, loans: { none: { deletedAt: null } } },
  category: { deletedAt: { lt: cutoff }, transactions: { none: { deletedAt: null } } },
});

/** How many rows each housekeeping task would remove with its default age. */
async function previewHousekeeping() {
  const now = new Date();
  const d = MAINTENANCE_DEFAULTS;
  const tw = tombstoneWhere(ago(d['purge-tombstones']));
  const [tokens, syncLog, tombstones, invites, auditEntries] = await Promise.all([
    prisma.refreshToken.count({ where: { OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: ago(7) } }] } }),
    prisma.syncOperation.count({ where: { processedAt: { lt: ago(d['prune-sync-log']) } } }),
    Promise.all(Object.entries(tw).map(([m, where]) => prisma[m].count({ where }))).then((c) => c.reduce((a, b) => a + b, 0)),
    prisma.personLink.count({ where: { status: 'pending', createdAt: { lt: ago(d['prune-invites']) } } }),
    prisma.auditLog.count({ where: { createdAt: { lt: ago(d['prune-audit']) } } }),
  ]);
  return {
    'prune-tokens': { removable: tokens, days: null },
    'prune-sync-log': { removable: syncLog, days: d['prune-sync-log'] },
    'purge-tombstones': { removable: tombstones, days: d['purge-tombstones'] },
    'prune-invites': { removable: invites, days: d['prune-invites'] },
    'prune-audit': { removable: auditEntries, days: d['prune-audit'] },
  };
}

export async function runMaintenance(req, task, { days }) {
  const age = days ?? MAINTENANCE_DEFAULTS[task];
  let removed;
  switch (task) {
    case 'prune-tokens':
      removed = await pruneRefreshTokens();
      break;
    case 'prune-sync-log':
      removed = await pruneSyncLog(age);
      break;
    case 'purge-tombstones': {
      const where = tombstoneWhere(ago(age));
      // Children first, so a loan whose repayment tombstones go now can go too next time.
      removed = 0;
      for (const model of ['repayment', 'loan', 'transaction', 'person', 'category']) {
        removed += (await prisma[model].deleteMany({ where: where[model] })).count;
      }
      break;
    }
    case 'prune-invites':
      removed = (await prisma.personLink.deleteMany({ where: { status: 'pending', createdAt: { lt: ago(age) } } })).count;
      break;
    case 'prune-audit':
      removed = await pruneAuditLog(age);
      break;
    default:
      throw notFound('Unknown maintenance task');
  }
  await audit({ actor: actorOf(req), action: 'admin.maintenance', details: { task, days: age, removed }, ip: req.ip });
  return { task, days: age, removed };
}

// ------------------------------------------------------------------ settings

export async function readSettings() {
  return { settings: await getSettings() };
}

export async function changeSettings(req, changes) {
  const before = await getSettings();
  const settings = await updateSettings(changes, req.user.id);
  const changed = Object.keys(changes).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(settings[k]));
  if (changed.length) await audit({ actor: actorOf(req), action: 'admin.settings', details: { changed }, ip: req.ip });
  return { settings };
}
