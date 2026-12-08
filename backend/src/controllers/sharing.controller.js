import * as sharing from '../services/sharing.service.js';

export const overview = async (req, res) => res.json(await sharing.overview(req.userId));
export const invite = async (req, res) => res.status(201).json({ link: await sharing.invite(req.userId, req.valid.body) });
export const accept = async (req, res) => res.json({ link: await sharing.acceptInvite(req.userId, req.params.id) });
export async function removeLink(req, res) {
  await sharing.removeLink(req.userId, req.params.id);
  res.status(204).end();
}
export const createRequest = async (req, res) => res.status(201).json({ request: await sharing.createRequest(req.userId, req.valid.body) });
export const confirm = async (req, res) => res.json(await sharing.respond(req.userId, req.params.id, true));
export const decline = async (req, res) => res.json(await sharing.respond(req.userId, req.params.id, false));
export async function cancel(req, res) {
  await sharing.cancelRequest(req.userId, req.params.id);
  res.status(204).end();
}
