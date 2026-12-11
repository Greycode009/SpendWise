/**
 * Admin insights: how SpendWise is used, across all regular accounts.
 *
 * Same privacy rule as the rest of the admin API: only counts and shares.
 * No amounts leave this file (loan amounts are compared in SQL to tell
 * settled from open, never returned), and categories are named only when
 * they are one of the built-in defaults; anything a user named themselves
 * is grouped as "Custom categories".
 */
import { PAYMENT_METHOD_LABELS } from '@spendwise/shared';
import { prisma } from '../lib/prisma.js';
import { badRequest } from '../utils/errors.js';

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const COHORT_WEEKS = 8;

const iso = (d) => d.toISOString().slice(0, 10);

/** Start of the UTC day, or of the UTC week (Monday, like Postgres date_trunc). */
function truncate(date, unit) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  if (unit === 'week') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d;
}

/** Every bucket key from `start` to now. */
function bucketKeys(start, unit) {
  const keys = [];
  const step = unit === 'week' ? WEEK : DAY;
  for (let t = start.getTime(); t <= Date.now(); t += step) keys.push(iso(new Date(t)));
  return keys;
}

function validTimeZone(tz) {
  if (!tz) return 'UTC';
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    throw badRequest('tz: must be a valid time zone such as Asia/Kathmandu');
  }
}

const pct = (part, whole) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);

export async function insights({ days, tz: rawTz }) {
  const tz = validTimeZone(rawTz);
  const now = new Date();
  const unit = days > 90 ? 'week' : 'day';
  const since = new Date(now.getTime() - days * DAY);
  const prevSince = new Date(now.getTime() - 2 * days * DAY);
  const seriesStart = truncate(since, unit);
  const cohortStart = truncate(new Date(now.getTime() - (COHORT_WEEKS - 1) * WEEK), 'week');
  const member = { role: 'user' };

  const [
    signupRows,
    usersBefore,
    activityRows,
    [periods],
    signupsNow,
    signupsPrev,
    totalUsers,
    dau,
    wau,
    mau,
    [funnel],
    [adoption],
    [depth],
    typeRows,
    methodRows,
    categoryRows,
    heatRows,
    [loans],
    cohortSizes,
    cohortRows,
  ] = await Promise.all([
    prisma.$queryRaw`SELECT to_char(date_trunc(${unit}, "createdAt"), 'YYYY-MM-DD') AS b, count(*)::int AS n
      FROM "User" WHERE role = 'user' AND "createdAt" >= ${seriesStart} GROUP BY 1`,
    prisma.user.count({ where: { ...member, createdAt: { lt: seriesStart } } }),
    prisma.$queryRaw`SELECT to_char(date_trunc(${unit}, c), 'YYYY-MM-DD') AS b,
        count(*) FILTER (WHERE k = 't')::int AS entries,
        count(*)::int AS records,
        count(DISTINCT uid)::int AS users
      FROM (
        SELECT "userId" AS uid, "createdAt" AS c, 't' AS k FROM "Transaction" WHERE "createdAt" >= ${seriesStart}
        UNION ALL SELECT "userId", "createdAt", 'l' FROM "Loan" WHERE "createdAt" >= ${seriesStart}
        UNION ALL SELECT "userId", "createdAt", 'r' FROM "Repayment" WHERE "createdAt" >= ${seriesStart}
      ) r GROUP BY 1`,
    prisma.$queryRaw`SELECT
        count(DISTINCT uid) FILTER (WHERE c >= ${since})::int AS active_now,
        count(DISTINCT uid) FILTER (WHERE c < ${since})::int AS active_prev,
        count(*) FILTER (WHERE c >= ${since} AND k = 't')::int AS entries_now,
        count(*) FILTER (WHERE c < ${since} AND k = 't')::int AS entries_prev,
        count(*) FILTER (WHERE c >= ${since} AND k = 'l')::int AS loans_now,
        count(*) FILTER (WHERE c < ${since} AND k = 'l')::int AS loans_prev
      FROM (
        SELECT "userId" AS uid, "createdAt" AS c, 't' AS k FROM "Transaction" WHERE "createdAt" >= ${prevSince}
        UNION ALL SELECT "userId", "createdAt", 'l' FROM "Loan" WHERE "createdAt" >= ${prevSince}
        UNION ALL SELECT "userId", "createdAt", 'r' FROM "Repayment" WHERE "createdAt" >= ${prevSince}
      ) r`,
    prisma.user.count({ where: { ...member, createdAt: { gte: since } } }),
    prisma.user.count({ where: { ...member, createdAt: { gte: prevSince, lt: since } } }),
    prisma.user.count({ where: member }),
    prisma.user.count({ where: { ...member, lastSeenAt: { gte: new Date(now - DAY) } } }),
    prisma.user.count({ where: { ...member, lastSeenAt: { gte: new Date(now - WEEK) } } }),
    prisma.user.count({ where: { ...member, lastSeenAt: { gte: new Date(now - 30 * DAY) } } }),
    // Activation of people who signed up in this period.
    prisma.$queryRaw`SELECT
        count(*)::int AS signed_up,
        count(*) FILTER (WHERE n >= 1)::int AS first_entry,
        count(*) FILTER (WHERE first_week)::int AS first_week,
        count(*) FILTER (WHERE n >= 10)::int AS ten_entries,
        count(*) FILTER (WHERE "lastSeenAt" >= ${new Date(now - WEEK)})::int AS active_week
      FROM (
        SELECT u."lastSeenAt",
          (SELECT count(*) FROM "Transaction" t WHERE t."userId" = u.id) AS n,
          EXISTS (SELECT 1 FROM "Transaction" t WHERE t."userId" = u.id AND t."createdAt" <= u."createdAt" + interval '7 days') AS first_week
        FROM "User" u WHERE u.role = 'user' AND u."createdAt" >= ${since}
      ) x`,
    // Which features people use, across every regular account.
    prisma.$queryRaw`SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Transaction" t WHERE t."userId" = u.id AND t."deletedAt" IS NULL))::int AS entries,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Transaction" t WHERE t."userId" = u.id AND t."deletedAt" IS NULL AND t.type = 'income'))::int AS income,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Person" p WHERE p."userId" = u.id AND p."deletedAt" IS NULL))::int AS people,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Loan" l WHERE l."userId" = u.id AND l."deletedAt" IS NULL))::int AS loans,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Repayment" r WHERE r."userId" = u.id AND r."deletedAt" IS NULL))::int AS repayments,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Category" c WHERE c."userId" = u.id AND c."deletedAt" IS NULL AND NOT c."isDefault"))::int AS custom_categories,
        count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "PersonLink" k WHERE k.status = 'accepted' AND (k."ownerId" = u.id OR k."inviteeId" = u.id)))::int AS shared,
        count(*) FILTER (WHERE u.currency <> 'NPR')::int AS other_currency
      FROM "User" u WHERE u.role = 'user'`,
    prisma.$queryRaw`SELECT
        COALESCE(avg(n), 0)::float8 AS mean,
        COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY n), 0)::float8 AS median,
        COALESCE(max(n), 0)::int AS max
      FROM (SELECT count(*) AS n FROM "Transaction" WHERE "deletedAt" IS NULL GROUP BY "userId") x`,
    prisma.$queryRaw`SELECT type::text AS key, count(*)::int AS n FROM "Transaction"
      WHERE "deletedAt" IS NULL AND "createdAt" >= ${since} GROUP BY 1`,
    prisma.$queryRaw`SELECT COALESCE("paymentMethod", 'none') AS key, count(*)::int AS n FROM "Transaction"
      WHERE "deletedAt" IS NULL AND "createdAt" >= ${since} GROUP BY 1 ORDER BY 2 DESC`,
    prisma.$queryRaw`SELECT
        CASE WHEN c.id IS NULL THEN 'No category' WHEN c."isDefault" THEN c.name ELSE 'Custom categories' END AS key,
        t.type::text AS type,
        count(*)::int AS n
      FROM "Transaction" t LEFT JOIN "Category" c ON c.id = t."categoryId"
      WHERE t."deletedAt" IS NULL AND t."createdAt" >= ${since}
      GROUP BY 1, 2 ORDER BY 3 DESC`,
    prisma.$queryRaw`SELECT
        extract(isodow FROM (t."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz})::int AS dow,
        extract(hour FROM (t."createdAt" AT TIME ZONE 'UTC') AT TIME ZONE ${tz})::int AS hour,
        count(*)::int AS n
      FROM "Transaction" t WHERE t."createdAt" >= ${since} GROUP BY 1, 2`,
    prisma.$queryRaw`SELECT
        count(*)::int AS total,
        count(*) FILTER (WHERE direction = 'lent')::int AS lent,
        count(*) FILTER (WHERE direction = 'borrowed')::int AS borrowed,
        count(*) FILTER (WHERE paid >= amount)::int AS settled,
        count(*) FILTER (WHERE paid < amount AND "dueDate" < CURRENT_DATE)::int AS overdue,
        count(*) FILTER (WHERE paid < amount AND ("dueDate" IS NULL OR "dueDate" >= CURRENT_DATE))::int AS open
      FROM (
        SELECT l.amount, l."dueDate", l.direction,
          COALESCE((SELECT sum(r.amount) FROM "Repayment" r WHERE r."loanId" = l.id AND r."deletedAt" IS NULL), 0) AS paid
        FROM "Loan" l WHERE l."deletedAt" IS NULL
      ) x`,
    prisma.$queryRaw`SELECT to_char(date_trunc('week', "createdAt"), 'YYYY-MM-DD') AS cohort, count(*)::int AS n
      FROM "User" WHERE role = 'user' AND "createdAt" >= ${cohortStart} GROUP BY 1`,
    prisma.$queryRaw`WITH c AS (
        SELECT id, date_trunc('week', "createdAt") AS wk FROM "User" WHERE role = 'user' AND "createdAt" >= ${cohortStart}
      ), a AS (
        SELECT DISTINCT "userId" AS uid, date_trunc('week', "createdAt") AS wk FROM (
          SELECT "userId", "createdAt" FROM "Transaction" WHERE "createdAt" >= ${cohortStart}
          UNION ALL SELECT "userId", "createdAt" FROM "Loan" WHERE "createdAt" >= ${cohortStart}
          UNION ALL SELECT "userId", "createdAt" FROM "Repayment" WHERE "createdAt" >= ${cohortStart}
        ) r
      )
      SELECT to_char(c.wk, 'YYYY-MM-DD') AS cohort, round(extract(epoch FROM a.wk - c.wk) / 604800)::int AS k, count(DISTINCT a.uid)::int AS n
      FROM c JOIN a ON a.uid = c.id AND a.wk >= c.wk GROUP BY 1, 2`,
  ]);

  // ---- series
  const keys = bucketKeys(seriesStart, unit);
  const signupMap = new Map(signupRows.map((r) => [r.b, r.n]));
  const activityMap = new Map(activityRows.map((r) => [r.b, r]));
  let running = usersBefore;
  const series = keys.map((b) => {
    const signups = signupMap.get(b) ?? 0;
    running += signups;
    const a = activityMap.get(b);
    return { bucket: b, signups, totalUsers: running, entries: a?.entries ?? 0, records: a?.records ?? 0, activeUsers: a?.users ?? 0 };
  });

  // ---- habits
  const heatmap = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const r of heatRows) heatmap[r.dow - 1][r.hour] = r.n;

  const categories = new Map();
  for (const r of categoryRows) {
    const key = `${r.type}:${r.key}`;
    categories.set(key, { name: r.key, type: r.type, count: (categories.get(key)?.count ?? 0) + r.n });
  }

  // ---- retention: share of each weekly sign-up cohort that added anything in week k after joining
  const thisWeek = truncate(now, 'week').getTime();
  const sizeOf = new Map(cohortSizes.map((r) => [r.cohort, r.n]));
  const cohorts = bucketKeys(cohortStart, 'week').map((week) => {
    const size = sizeOf.get(week) ?? 0;
    const elapsed = Math.round((thisWeek - new Date(`${week}T00:00:00Z`).getTime()) / WEEK);
    const weeks = Array.from({ length: COHORT_WEEKS }, (_, k) => {
      if (k > elapsed) return null; // that week has not happened yet
      return cohortRows.find((r) => r.cohort === week && r.k === k)?.n ?? 0;
    });
    return { week, size, weeks };
  });

  return {
    days,
    unit,
    timeZone: tz,
    generatedAt: now.toISOString(),
    totals: {
      users: totalUsers,
      signups: { now: signupsNow, prev: signupsPrev },
      activeUsers: { now: periods.active_now, prev: periods.active_prev },
      entries: { now: periods.entries_now, prev: periods.entries_prev },
      loans: { now: periods.loans_now, prev: periods.loans_prev },
    },
    engagement: { dau, wau, mau, stickiness: pct(dau, mau) },
    series,
    funnel: {
      signedUp: funnel.signed_up,
      firstEntry: funnel.first_entry,
      firstWeek: funnel.first_week,
      tenEntries: funnel.ten_entries,
      activeThisWeek: funnel.active_week,
    },
    adoption: {
      total: adoption.total,
      features: [
        { key: 'entries', label: 'Added an entry', users: adoption.entries },
        { key: 'income', label: 'Recorded income', users: adoption.income },
        { key: 'people', label: 'Added a person', users: adoption.people },
        { key: 'loans', label: 'Tracked a loan', users: adoption.loans },
        { key: 'repayments', label: 'Recorded a repayment', users: adoption.repayments },
        { key: 'customCategories', label: 'Made their own category', users: adoption.custom_categories },
        { key: 'shared', label: 'Shares a ledger', users: adoption.shared },
        { key: 'otherCurrency', label: 'Uses a currency other than NPR', users: adoption.other_currency },
      ].map((f) => ({ ...f, share: pct(f.users, adoption.total) })),
    },
    depth: { mean: Math.round(depth.mean * 10) / 10, median: depth.median, max: depth.max },
    habits: {
      types: Object.fromEntries(typeRows.map((r) => [r.key, r.n])),
      paymentMethods: methodRows.map((r) => ({ key: r.key, label: r.key === 'none' ? 'Not set' : PAYMENT_METHOD_LABELS[r.key] || r.key, count: r.n })),
      categories: [...categories.values()].sort((a, b) => b.count - a.count).slice(0, 10),
      heatmap,
    },
    loans,
    cohorts,
  };
}
