import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomPin } from './race/pin';

/** packages/client/dist, resolved from this file so the working directory does not matter. */
const BUILT_CLIENT_DIR = fileURLToPath(new URL('../../client/dist/', import.meta.url));

export interface AppConfig {
  port: number;
  host: string;
  /** SQLite file path, or ':memory:'. */
  dbPath: string;
  /** Length of the 3-2-1 countdown before a race starts. */
  countdownMs: number;
  /** Race engine tick interval (timeouts, race limit). */
  tickMs: number;
  /** Wall clock; injected so tests can control it. */
  now: () => number;
  rng: () => number;
  /** Draws the session PIN: an integer in [0, 1_000_000). Cryptographic by default; injectable for tests. */
  randomPin: () => number;
  /** Directory of the built SPA, or null when the client has not been built. */
  clientDir: string | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const port = env.PORT ? Number(env.PORT) : 3000;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`Invalid PORT: ${env.PORT}`);
  const dbPath = env.DB_PATH || './data/ioe-race.db';
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
  return {
    port,
    host: env.HOST || '0.0.0.0',
    dbPath,
    countdownMs: 3000,
    tickMs: 100,
    now: Date.now,
    rng: Math.random,
    randomPin,
    clientDir: existsSync(join(BUILT_CLIENT_DIR, 'index.html')) ? BUILT_CLIENT_DIR : null,
  };
}
