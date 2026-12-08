import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserConfig } from 'vite';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

async function proxy(): Promise<Record<string, unknown>> {
  vi.resetModules();
  // Dynamic on purpose: the config reads PORT when the module is evaluated, so each case re-imports it.
  const config = (await import('../vite.config')).default as UserConfig;
  return config.server?.proxy as Record<string, unknown>;
}

describe('vite dev proxy', () => {
  it('targets the API on PORT, the same variable the server reads', async () => {
    vi.stubEnv('PORT', '3100');
    expect(await proxy()).toEqual({
      '/api': 'http://localhost:3100',
      '/socket.io': { target: 'http://localhost:3100', ws: true },
    });
  });

  it('defaults to port 3000', async () => {
    vi.stubEnv('PORT', undefined);
    expect((await proxy())['/api']).toBe('http://localhost:3000');
  });
});
