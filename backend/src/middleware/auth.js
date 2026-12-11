import { prisma } from '../lib/prisma.js';
import { verifyAccessToken } from '../services/auth.service.js';
import { forbidden, unauthorized } from '../utils/errors.js';

// lastSeenAt is written at most this often per user, to keep requests cheap.
const SEEN_EVERY_MS = 5 * 60_000;

/**
 * Require a valid "Authorization: Bearer <accessToken>" header for an account
 * that still exists and is not disabled. Sets req.userId and req.user
 * ({ id, email, role }).
 */
export async function requireAuth(req, _res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized());
  try {
    const userId = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, role: true, disabledAt: true, lastSeenAt: true },
    });
    if (!user) throw unauthorized('Account no longer exists', 'INVALID_TOKEN');
    if (user.disabledAt) throw unauthorized('This account has been disabled', 'ACCOUNT_DISABLED');
    req.userId = user.id;
    req.user = { id: user.id, email: user.email, role: user.role };
    if (!user.lastSeenAt || Date.now() - user.lastSeenAt.getTime() > SEEN_EVERY_MS) {
      prisma.user.update({ where: { id: user.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
    }
    next();
  } catch (err) {
    next(err);
  }
}

/** Only for routes after requireAuth: the account must have the admin role. */
export function requireAdmin(req, _res, next) {
  if (req.user?.role !== 'admin') return next(forbidden('Admins only', 'ADMIN_ONLY'));
  next();
}

/**
 * Only for routes after requireAuth: the ledger (records, sync, dashboard,
 * sharing) belongs to regular accounts. Admin accounts run the service and
 * have no ledger of their own.
 */
export function requireMember(req, _res, next) {
  if (req.user?.role === 'admin') return next(forbidden('Admin accounts do not have a ledger. Use the admin panel', 'ADMIN_ACCOUNT'));
  next();
}
