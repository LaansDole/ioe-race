// Deletes the E2E database (DB_PATH, with its WAL files) so every run starts at first-run setup.
// Playwright's webServer command runs this just before `pnpm start`, with webServer.env. It cannot
// be a globalSetup: Playwright starts the web server first, so the file would already be open.
import { rmSync } from 'node:fs';

const db = process.env.DB_PATH;
if (!db) {
  console.error('reset-db: DB_PATH is not set; refusing to guess which database to delete.');
  process.exit(1);
}
try {
  for (const suffix of ['', '-wal', '-shm']) rmSync(`${db}${suffix}`, { force: true });
} catch (err) {
  if (err.code !== 'EBUSY' && err.code !== 'EPERM') throw err;
  console.error(
    `reset-db: cannot delete ${db} (${err.code}): another process still has it open, most likely a ` +
      'server left over from an earlier e2e run. Stop that process and run the tests again.',
  );
  process.exit(1);
}
