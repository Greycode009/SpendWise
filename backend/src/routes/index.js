import { Router } from 'express';
import * as authCtl from '../controllers/auth.controller.js';
import * as syncCtl from '../controllers/sync.controller.js';
import * as dashCtl from '../controllers/dashboard.controller.js';
import * as shareCtl from '../controllers/sharing.controller.js';
import * as adminCtl from '../controllers/admin.controller.js';
import { publicStatus } from '../services/settings.service.js';
import { categories, loans, people, repayments, transactions } from '../controllers/records.controller.js';
import { requireAdmin, requireAuth, requireMember } from '../middleware/auth.js';
import { authLimiter } from '../middleware/rateLimit.js';
import { validate } from '../middleware/validate.js';
import { notFound } from '../utils/errors.js';
import { isUuid } from '../utils/ids.js';
import {
  adminAuditQuerySchema,
  adminCreateUserSchema,
  adminInsightsQuerySchema,
  adminDeleteSchema,
  adminDisableSchema,
  adminMaintenanceSchema,
  adminSettingsSchema,
  adminSyncQuerySchema,
  adminUpdateUserSchema,
  adminUserQuerySchema,
  changePasswordSchema,
  convertCurrencySchema,
  inviteSchema,
  settlementSchema,
  loginSchema,
  monthQuerySchema,
  refreshSchema,
  registerSchema,
  syncPullSchema,
  syncPushSchema,
  transactionQuerySchema,
  updateProfileSchema,
} from '../validators/schemas.js';

export const router = Router();

// Unknown / malformed ids are simply "not found" (and never reach the database).
router.param('id', (_req, _res, next, id) => (isUuid(id) ? next() : next(notFound())));

router.get('/health', (_req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));
// Sign-up availability and the announcement banner; readable before signing in.
router.get('/app/status', async (_req, res) => res.json(await publicStatus()));

// ---------------------------------------------------------------- auth
router.post('/auth/register', authLimiter, validate(registerSchema), authCtl.register);
router.post('/auth/login', authLimiter, validate(loginSchema), authCtl.login);
router.post('/auth/refresh', validate(refreshSchema), authCtl.refresh);
router.post('/auth/logout', authCtl.logout);
router.get('/auth/me', requireAuth, authCtl.me);
router.patch('/auth/me', requireAuth, validate(updateProfileSchema), authCtl.updateMe);
router.post('/auth/me/convert-currency', requireAuth, requireMember, validate(convertCurrencySchema), authCtl.convertCurrency);
router.post('/auth/me/password', authLimiter, requireAuth, validate(changePasswordSchema), authCtl.changePassword);

// Everything below requires a valid access token.
router.use(requireAuth);

// ---------------------------------------------------------------- admin
// Accounts, counts and health only: no admin route returns anyone's amounts,
// descriptions, notes or ledger contacts.
const admin = Router();
admin.use(requireAdmin);
admin.param('id', (_req, _res, next, id) => (isUuid(id) ? next() : next(notFound())));
admin.get('/overview', adminCtl.overview);
admin.get('/users', validate(adminUserQuerySchema, 'query'), adminCtl.listUsers);
admin.post('/users', validate(adminCreateUserSchema), adminCtl.createUser);
admin.get('/users/:id', adminCtl.getUser);
admin.patch('/users/:id', validate(adminUpdateUserSchema), adminCtl.updateUser);
admin.post('/users/:id/disable', validate(adminDisableSchema), adminCtl.disableUser);
admin.post('/users/:id/enable', adminCtl.enableUser);
admin.post('/users/:id/sign-out', adminCtl.revokeSessions);
admin.delete('/users/:id/sessions/:sessionId', adminCtl.revokeSession);
admin.post('/users/:id/reset-password', adminCtl.resetPassword);
admin.delete('/users/:id', validate(adminDeleteSchema), adminCtl.deleteUser);
admin.get('/audit', validate(adminAuditQuerySchema, 'query'), adminCtl.audit);
admin.get('/insights', validate(adminInsightsQuerySchema, 'query'), adminCtl.insights);
admin.get('/sync', validate(adminSyncQuerySchema, 'query'), adminCtl.sync);
admin.get('/system', adminCtl.system);
admin.post('/maintenance', validate(adminMaintenanceSchema), adminCtl.maintenance);
admin.get('/settings', adminCtl.settings);
admin.patch('/settings', validate(adminSettingsSchema), adminCtl.updateSettings);
router.use('/admin', admin);

// Everything below is the personal ledger, for regular accounts only.
router.use(requireMember);

/** Register list/get/create/update/delete routes for one entity. */
function resource(path, ctl, { listValidator } = {}) {
  router.get(path, ...(listValidator ? [listValidator] : []), ctl.list);
  router.post(path, ctl.create);
  router.get(`${path}/:id`, ctl.get);
  router.patch(`${path}/:id`, ctl.update);
  router.delete(`${path}/:id`, ctl.remove);
}

resource('/categories', categories);
resource('/transactions', transactions, { listValidator: validate(transactionQuerySchema, 'query') });
resource('/people', people);
resource('/loans', loans);

router.get('/loans/:id/repayments', repayments.listForLoan);
router.post('/loans/:id/repayments', repayments.createForLoan);
router.get('/repayments/:id', repayments.get);
router.patch('/repayments/:id', repayments.update);
router.delete('/repayments/:id', repayments.remove);

// ---------------------------------------------------------------- sharing
router.get('/sharing', shareCtl.overview);
router.post('/sharing/links', validate(inviteSchema), shareCtl.invite);
router.post('/sharing/links/:id/accept', shareCtl.accept);
router.delete('/sharing/links/:id', shareCtl.removeLink);
router.post('/sharing/requests', validate(settlementSchema), shareCtl.createRequest);
router.post('/sharing/requests/:id/confirm', shareCtl.confirm);
router.post('/sharing/requests/:id/decline', shareCtl.decline);
router.delete('/sharing/requests/:id', shareCtl.cancel);

// ---------------------------------------------------------------- dashboard
router.get('/dashboard/summary', validate(monthQuerySchema, 'query'), dashCtl.summary);
router.get('/dashboard/analytics', validate(monthQuerySchema, 'query'), dashCtl.analytics);

// ---------------------------------------------------------------- sync
router.post('/sync/push', validate(syncPushSchema), syncCtl.push);
router.get('/sync/pull', validate(syncPullSchema, 'query'), syncCtl.pull);
