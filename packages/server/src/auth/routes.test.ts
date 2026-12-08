import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../app';
import { loadConfig } from '../config';

let app: App;
beforeEach(async () => {
  app = await createApp(loadConfig({ DB_PATH: ':memory:' }));
});
afterEach(() => app.close());

const post = (url: string, payload?: object, cookie?: string) =>
  app.fastify.inject({ method: 'POST', url, payload, headers: cookie ? { cookie } : {} });
const me = (cookie?: string) =>
  app.fastify.inject({ method: 'GET', url: '/api/auth/me', headers: cookie ? { cookie } : {} }).then((r) => r.json());

async function setup(): Promise<string> {
  const res = await post('/api/auth/setup', { name: 'Cô Lan', password: 'secret12' });
  return `sid=${res.cookies.find((c) => c.name === 'sid')!.value}`;
}

describe('auth routes', () => {
  it('me reports setupRequired before the first teacher exists', async () => {
    expect(await me()).toEqual({ setupRequired: true, authenticated: false, name: null });
  });

  it('setup creates the teacher once and logs in with an HttpOnly, SameSite=Lax sid cookie', async () => {
    const res = await post('/api/auth/setup', { name: '  Cô   Lan ', password: 'secret12' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ name: 'Cô Lan' });
    const sid = res.cookies.find((c) => c.name === 'sid')!;
    expect(sid.value).toMatch(/^[0-9a-f]{64}$/);
    const header = String(res.headers['set-cookie']);
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/SameSite=Lax/);
    expect(header).toMatch(/Path=\//);

    expect(await me(`sid=${sid.value}`)).toEqual({ setupRequired: false, authenticated: true, name: 'Cô Lan' });
    expect(await me()).toEqual({ setupRequired: false, authenticated: false, name: null });

    const again = await post('/api/auth/setup', { name: 'Thầy Hùng', password: 'another1' });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual({ error: 'already_setup' });
  });

  it('setup rejects an empty name, a short password and malformed bodies, and creates nothing', async () => {
    const cases: [object, string][] = [
      [{ name: '   ', password: 'secret12' }, 'bad_name'],
      [{ name: 'Cô Lan', password: '12345' }, 'bad_password'],
      [{ name: 'Cô Lan' }, 'bad_request'],
    ];
    for (const [payload, error] of cases) {
      const res = await post('/api/auth/setup', payload);
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error });
    }
    const broken = await app.fastify.inject({
      method: 'POST',
      url: '/api/auth/setup',
      headers: { 'content-type': 'application/json' },
      payload: '{"name":',
    });
    expect(broken.statusCode).toBe(400);
    expect(broken.json()).toEqual({ error: 'bad_request' });
    expect((await me()).setupRequired).toBe(true);
  });

  it('login accepts the right password and rejects a wrong one with bad_credentials', async () => {
    expect((await post('/api/auth/login', { password: 'secret12' })).json()).toEqual({ error: 'bad_credentials' });
    const setupCookie = await setup();

    const wrong = await post('/api/auth/login', { password: 'Secret12' });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json()).toEqual({ error: 'bad_credentials' });
    expect(wrong.headers['set-cookie']).toBeUndefined();

    const right = await post('/api/auth/login', { password: 'secret12' });
    expect(right.statusCode).toBe(200);
    expect(right.json()).toEqual({ name: 'Cô Lan' });
    const cookie = `sid=${right.cookies.find((c) => c.name === 'sid')!.value}`;
    expect(cookie).not.toBe(setupCookie);
    expect((await me(cookie)).authenticated).toBe(true);
  });

  it('logout destroys the session and clears the cookie', async () => {
    const cookie = await setup();
    const res = await post('/api/auth/logout', undefined, cookie);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({});
    expect(res.cookies.find((c) => c.name === 'sid')!.value).toBe('');
    expect((await me(cookie)).authenticated).toBe(false);
  });
});
