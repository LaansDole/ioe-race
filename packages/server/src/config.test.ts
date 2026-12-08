import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadConfig } from './config';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('loadConfig', () => {
  it('reads PORT, HOST and DB_PATH and creates the database directory', () => {
    const dir = mkdtempSync(join(tmpdir(), 'vedich-'));
    dirs.push(dir);
    const dbPath = join(dir, 'nested', 'race.db');
    const config = loadConfig({ PORT: '3100', HOST: '127.0.0.1', DB_PATH: dbPath });
    expect(config).toMatchObject({ port: 3100, host: '127.0.0.1', dbPath, countdownMs: 3000, tickMs: 100 });
    expect(existsSync(join(dir, 'nested'))).toBe(true);
  });

  it('defaults to port 3000 on all interfaces with ./data/ioe-race.db, the real clock and Math.random', () => {
    const config = loadConfig({});
    expect(config).toMatchObject({ port: 3000, host: '0.0.0.0', dbPath: './data/ioe-race.db' });
    expect(config.now).toBe(Date.now);
    expect(config.rng).toBe(Math.random);
  });

  it('accepts :memory: without touching the disk and rejects a bad PORT', () => {
    expect(loadConfig({ DB_PATH: ':memory:' }).dbPath).toBe(':memory:');
    expect(() => loadConfig({ PORT: 'abc' })).toThrow('Invalid PORT: abc');
  });
});

it('A19: randomPin draws integers below one million', () => {
  const { randomPin } = loadConfig({ DB_PATH: ':memory:' });
  for (let i = 0; i < 50; i++) {
    const n = randomPin();
    expect(Number.isInteger(n) && n >= 0 && n < 1_000_000).toBe(true);
  }
});
