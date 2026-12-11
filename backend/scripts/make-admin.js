/**
 * Manage admin accounts from the server. Nobody can become an admin from the
 * app itself, so the first admin is made here.
 *
 * Admins run the service and have no ledger: an admin account signs in to the
 * admin panel only. Use a separate account for your own money.
 *
 *   npm run admin:grant -- admin@example.com --create [--name "Your Name"]
 *       create a new admin account and print a one-time password
 *   npm run admin:grant -- someone@example.com
 *       turn an existing account into an admin (its ledger is kept but hidden)
 *   npm run admin:grant -- someone@example.com --revoke
 *       turn an admin back into a regular account
 */
import crypto from 'node:crypto';
import { prisma } from '../src/lib/prisma.js';
import { audit } from '../src/services/audit.service.js';
import { register, seedDefaultCategories } from '../src/services/auth.service.js';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const nameValue = option('name');
const email = args.find((a) => !a.startsWith('--') && a !== nameValue)?.trim().toLowerCase();

function oneTimePassword() {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.randomBytes(14), (b) => alphabet[b % alphabet.length]).join('');
}

async function main() {
  if (!email) {
    console.error('Usage: npm run admin:grant -- <email> [--create [--name "Name"]] [--revoke]');
    process.exitCode = 1;
    return;
  }
  const user = await prisma.user.findUnique({ where: { email } });

  if (flag('create')) {
    if (user) {
      console.error(`${email} already exists. Leave out --create to make it an admin.`);
      process.exitCode = 1;
      return;
    }
    const password = oneTimePassword();
    const { user: created } = await register({ name: nameValue || 'Admin', email, password, role: 'admin' });
    await prisma.refreshToken.deleteMany({ where: { userId: created.id } });
    await audit({ action: 'admin.user.create', target: created, details: { role: 'admin', via: 'command line' } });
    console.log(`Admin account created: ${email}`);
    console.log(`One-time password:     ${password}`);
    console.log('Sign in with it and change it in the admin panel under Account.');
    return;
  }

  if (!user) {
    console.error(`No account with the email ${email}. Add --create to make a new admin account.`);
    process.exitCode = 1;
    return;
  }
  const revoke = flag('revoke');
  const role = revoke ? 'user' : 'admin';
  if (revoke && user.role === 'admin') {
    const others = await prisma.user.count({ where: { role: 'admin', disabledAt: null, id: { not: user.id } } });
    if (!others) console.warn('Warning: this was the last active admin.');
  }
  await prisma.$transaction(async (tx) => {
    await tx.user.update({ where: { id: user.id }, data: { role, ...(revoke ? {} : { disabledAt: null, disabledReason: null }) } });
    if (revoke && (await tx.category.count({ where: { userId: user.id } })) === 0) await seedDefaultCategories(user.id, tx);
  });
  await audit({ action: 'admin.user.role', target: user, details: { role, via: 'command line' } });
  console.log(`${email} is now ${role === 'admin' ? 'an admin. Its ledger is kept but hidden while it is an admin' : 'a regular account'}.`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
