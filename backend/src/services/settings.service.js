/**
 * App-wide settings an admin can change while the server runs.
 * Stored in the AppSetting table; read through a short in-process cache so
 * hot paths (registration, the announcement banner) stay cheap.
 */
import { prisma } from '../lib/prisma.js';

export const SETTING_DEFAULTS = {
  registrationOpen: true,
  // Shown as a banner to every signed-in user while non-empty.
  announcement: '',
  announcementTone: 'info', // info | warn
};

const CACHE_MS = 30_000;
let cache = null;
let cachedAt = 0;

export async function getSettings() {
  if (cache && Date.now() - cachedAt < CACHE_MS) return cache;
  const rows = await prisma.appSetting.findMany({ where: { key: { in: Object.keys(SETTING_DEFAULTS) } } });
  const next = { ...SETTING_DEFAULTS };
  for (const row of rows) next[row.key] = row.value;
  cache = next;
  cachedAt = Date.now();
  return next;
}

export async function updateSettings(changes, actorId) {
  const entries = Object.entries(changes).filter(([key]) => key in SETTING_DEFAULTS);
  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.appSetting.upsert({
        where: { key },
        create: { key, value, updatedById: actorId },
        update: { value, updatedById: actorId },
      }),
    ),
  );
  cache = null;
  return getSettings();
}

/** The part of the settings any client may read, signed in or not. */
export async function publicStatus() {
  const s = await getSettings();
  return {
    registrationOpen: s.registrationOpen !== false,
    announcement: s.announcement ? { text: s.announcement, tone: s.announcementTone === 'warn' ? 'warn' : 'info' } : null,
  };
}
