import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserConfig } from 'vite';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function devServer(): Promise<NonNullable<UserConfig['server']>> {
  vi.resetModules();
  // Dynamic on purpose: the config reads its variables when the module is evaluated, so each case re-imports it.
  const config = (await import('../vite.config')).default as UserConfig;
  return config.server!;
}
const proxy = async () => (await devServer()).proxy as Record<string, { target: string }>;

describe('vite dev proxy', () => {
  it('targets the API on PORT, the same variable the server reads', async () => {
    vi.stubEnv('PORT', '3100');
    // xfwd: the API must learn who a proxied request was for (the setup route refuses remote ones).
    expect(await proxy()).toEqual({
      '/api': { target: 'http://localhost:3100', xfwd: true },
      '/socket.io': { target: 'http://localhost:3100', ws: true, xfwd: true },
    });
  });

  it('defaults to port 3000', async () => {
    vi.stubEnv('PORT', undefined);
    expect((await proxy())['/api'].target).toBe('http://localhost:3000');
  });

  it('A16: listens on this machine only, and on the LAN only when VEDICH_DEV_LAN=1', async () => {
    vi.stubEnv('VEDICH_DEV_LAN', undefined);
    expect((await devServer()).host).toBe('localhost');
    vi.stubEnv('VEDICH_DEV_LAN', '1');
    expect((await devServer()).host).toBe(true);
  });
});
