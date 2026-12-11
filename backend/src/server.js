import { createApp } from './app.js';
import { assertProductionConfig, config } from './config.js';
import { prisma } from './lib/prisma.js';
import { pruneRefreshTokens } from './services/auth.service.js';
import { pruneSyncLog } from './services/sync.service.js';
import { pruneAuditLog } from './services/audit.service.js';

assertProductionConfig();

const app = createApp();
const server = app.listen(config.port, () => {
  console.log(`SpendWise API listening on http://localhost:${config.port} (${config.env})`);
});

// Housekeeping once a day: drop expired refresh tokens, old sync op ids and year-old audit entries.
async function housekeeping() {
  try {
    const [tokens, ops, entries] = await Promise.all([pruneRefreshTokens(), pruneSyncLog(), pruneAuditLog()]);
    if (tokens || ops || entries) console.log(`[housekeeping] removed ${tokens} tokens, ${ops} sync log entries, ${entries} audit entries`);
  } catch (err) {
    console.error('[housekeeping] failed', err.message);
  }
}
setTimeout(housekeeping, 10_000).unref();
setInterval(housekeeping, 24 * 60 * 60 * 1000).unref();

async function shutdown(signal) {
  console.log(`${signal} received, shutting down…`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
