import { rmSync } from 'node:fs';

/** Relative to the repository root; `pnpm start` resolves DB_PATH against it. */
export const E2E_DB = 'data/e2e.db';

/** Deletes the E2E database and its WAL files so every run starts at first-run setup. */
export function resetE2eDb(): void {
  for (const suffix of ['', '-wal', '-shm']) rmSync(`${E2E_DB}${suffix}`, { force: true });
}
