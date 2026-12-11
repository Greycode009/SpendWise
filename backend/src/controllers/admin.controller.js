import * as admin from '../services/admin.service.js';
import { insights as buildInsights } from '../services/insights.service.js';
import { badRequest } from '../utils/errors.js';

export const overview = async (_req, res) => res.json(await admin.overview());

export const listUsers = async (req, res) => res.json(await admin.listUsers(req.valid.query));
export const getUser = async (req, res) => res.json(await admin.getUser(req.params.id));
export const createUser = async (req, res) => res.status(201).json(await admin.createUser(req, req.valid.body));
export const updateUser = async (req, res) => res.json(await admin.updateUser(req, req.params.id, req.valid.body));
export const disableUser = async (req, res) => res.json(await admin.disableUser(req, req.params.id, req.valid.body));
export const enableUser = async (req, res) => res.json(await admin.enableUser(req, req.params.id));
export const revokeSessions = async (req, res) => res.json(await admin.revokeUserSessions(req, req.params.id));
export const resetPassword = async (req, res) => res.json(await admin.resetPassword(req, req.params.id));

export async function revokeSession(req, res) {
  const { sessionId } = req.params;
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) throw badRequest('Invalid session id');
  res.json(await admin.revokeOneSession(req, req.params.id, sessionId));
}

export async function deleteUser(req, res) {
  await admin.deleteUser(req, req.params.id, req.valid.body);
  res.status(204).end();
}

export const audit = async (req, res) => res.json(await admin.listAudit(req.valid.query));
export const insights = async (req, res) => res.json(await buildInsights(req.valid.query));
export const sync = async (req, res) => res.json(await admin.syncHealth(req.valid.query));
export const system = async (_req, res) => res.json(await admin.system());
export const maintenance = async (req, res) => res.json(await admin.runMaintenance(req, req.valid.body.task, req.valid.body));
export const settings = async (_req, res) => res.json(await admin.readSettings());
export const updateSettings = async (req, res) => res.json(await admin.changeSettings(req, req.valid.body));
