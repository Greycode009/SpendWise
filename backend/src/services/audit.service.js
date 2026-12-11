/**
 * Audit log writer. Recording must never break the action it describes, so
 * failures are logged and swallowed.
 *
 * Actions use "area.verb" names, e.g. auth.login, admin.user.disable.
 * `details` holds context such as changed field names or counts, never
 * amounts, descriptions or other financial data.
 */
import { prisma } from '../lib/prisma.js';

export async function audit({ actor, action, target, details, ip }) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actor?.id ?? null,
        actorEmail: actor?.email ?? null,
        action,
        targetUserId: target?.id ?? null,
        targetEmail: target?.email ?? null,
        details: details ?? undefined,
        ip: ip ? String(ip).slice(0, 64) : null,
      },
    });
  } catch (err) {
    console.error('[audit] could not record', action, err.message);
  }
}

/** Remove entries older than `days` (default one year). */
export async function pruneAuditLog(days = 365) {
  const { count } = await prisma.auditLog.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - days * 86_400_000) } } });
  return count;
}
