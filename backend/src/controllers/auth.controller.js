import * as auth from '../services/auth.service.js';
import { convertCurrency as convertCurrencyService } from '../services/currency.service.js';
import { audit } from '../services/audit.service.js';
import { getSettings } from '../services/settings.service.js';
import { forbidden } from '../utils/errors.js';

const ua = (req) => req.get('user-agent');

export async function register(req, res) {
  const settings = await getSettings();
  if (settings.registrationOpen === false) throw forbidden('New sign-ups are closed at the moment', 'REGISTRATION_CLOSED');
  const result = await auth.register(req.valid.body, ua(req));
  await audit({ actor: result.user, action: 'auth.register', target: result.user, ip: req.ip });
  res.status(201).json(result);
}

export async function login(req, res) {
  const { email } = req.valid.body;
  try {
    const result = await auth.login(req.valid.body, ua(req));
    await audit({ actor: result.user, action: 'auth.login', target: result.user, ip: req.ip });
    res.json(result);
  } catch (err) {
    const reason = err.code === 'ACCOUNT_DISABLED' ? 'disabled' : 'credentials';
    await audit({ action: 'auth.login_failed', target: { email }, details: { reason }, ip: req.ip });
    throw err;
  }
}

export async function changePassword(req, res) {
  const result = await auth.changePassword(req.userId, req.valid.body, ua(req));
  await audit({ actor: result.user, action: 'auth.password_change', target: result.user, ip: req.ip });
  res.json(result);
}

export async function refresh(req, res) {
  res.json(await auth.refresh(req.valid.body.refreshToken, ua(req)));
}

export async function logout(req, res) {
  await auth.logout(req.body?.refreshToken);
  res.status(204).end();
}

export async function me(req, res) {
  res.json({ user: await auth.getProfile(req.userId) });
}

export async function updateMe(req, res) {
  res.json({ user: await auth.updateProfile(req.userId, req.valid.body) });
}

export async function convertCurrency(req, res) {
  res.json(await convertCurrencyService(req.userId, req.valid.body));
}
