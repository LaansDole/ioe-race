import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp, type App } from '../app';
import { loadConfig } from '../config';
import { isLocalAddress } from './routes';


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

  it('login is locked after five failures and recovers after the lockout', async () => {
    let now = 1_700_000_000_000;
    const app2 = await createApp({ ...loadConfig({ DB_PATH: ':memory:' }), now: () => now });
    const post = (payload?: object) => app2.fastify.inject({ method: 'POST', url: '/api/auth/login', payload });
    try {
      await app2.fastify.inject({ method: 'POST', url: '/api/auth/setup', payload: { name: 'Cô Lan', password: 'secret12' } });
      for (let i = 0; i < 5; i++) {
        const wrong = await post({ password: `guess-${i}` });
        expect(wrong.statusCode).toBe(401);
        expect(wrong.json()).toEqual({ error: 'bad_credentials' });
      }
      // The right password is also refused while the lock is on.
      const locked = await post({ password: 'secret12' });
      expect(locked.statusCode).toBe(429);
      expect(locked.json()).toEqual({ error: 'locked' });
      now += 30_000;
      expect((await post({ password: 'secret12' })).statusCode).toBe(200);
      // A successful login clears the failure count: four misses do not lock.
      for (let i = 0; i < 4; i++) expect((await post({ password: 'nope' })).statusCode).toBe(401);
      expect((await post({ password: 'secret12' })).statusCode).toBe(200);
    } finally {
      await app2.close();
    }
  });

  it('setup is only allowed from this machine, not from another LAN device', async () => {
    const remote = await app.fastify.inject({
      method: 'POST',
      url: '/api/auth/setup',
      payload: { name: 'Thầy Hùng', password: 'secret12' },
      remoteAddress: '192.168.1.50',
    });
    expect(remote.statusCode).toBe(403);
    expect(remote.json()).toEqual({ error: 'forbidden_remote' });
    expect((await me()).setupRequired).toBe(true);
    // The documented first-run flow (open localhost on the teacher's laptop) still works.
    const local = await post('/api/auth/setup', { name: 'Cô Lan', password: 'secret12' });
    expect(local.statusCode).toBe(200);
  });
  it('setup also accepts this machine\'s own LAN address: the teacher may open the printed URL on the same laptop', async () => {
    const ifaces: NodeJS.Dict<NetworkInterfaceInfo[]> = {
      en0: [
        {
          family: 'IPv4',
          address: '192.168.18.151',
          netmask: '255.255.255.0',
          mac: 'aa:bb:cc:dd:ee:ff',
          internal: false,
          cidr: '192.168.18.151/24',
        },
      ],
    };
    expect(isLocalAddress('127.0.0.1', ifaces)).toBe(true);
    expect(isLocalAddress('::1', ifaces)).toBe(true);
    expect(isLocalAddress('192.168.18.151', ifaces)).toBe(true);
    expect(isLocalAddress('192.168.1.50', ifaces)).toBe(false);
    // The real interfaces of the machine running this test count as local too.
    const own = networkInterfaces();
    for (const list of Object.values(own)) {
      for (const a of list ?? []) expect(isLocalAddress(a.address, own)).toBe(true);
    }
  });

  it('a locked-out remote address does not block the teacher on this machine', async () => {
    const app2 = await createApp(loadConfig({ DB_PATH: ':memory:' }));
    const login = (password: string, remoteAddress?: string) =>
      app2.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { password }, remoteAddress });
    try {
      await app2.fastify.inject({ method: 'POST', url: '/api/auth/setup', payload: { name: 'Cô Lan', password: 'secret12' } });
      for (let i = 0; i < 5; i++) expect((await login(`guess-${i}`, '192.168.1.50')).statusCode).toBe(401);
      expect((await login('secret12', '192.168.1.50')).statusCode).toBe(429);
      // The lock is per address: the teacher at this machine still signs in.
      expect((await login('secret12')).statusCode).toBe(200);
    } finally {
      await app2.close();
    }
  });

  it('A7: parallel guesses cannot outrun the lockout', async () => {
    await setup();
    const res = await Promise.all(
      Array.from({ length: 40 }, (_, i) => post('/api/auth/login', { password: i === 39 ? 'secret12' : `guess-${i}` })),
    );
    const codes = res.map((r) => r.statusCode);
    expect(codes.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(codes.slice(5).every((c) => c === 429)).toBe(true);
    // Five misses were counted: the address is locked now.
    expect((await post('/api/auth/login', { password: 'secret12' })).statusCode).toBe(429);
  });

  it('A8: lockouts belong to one app, leave nothing behind on success and expired entries are pruned', async () => {
    await setup();
    for (let i = 0; i < 5; i++) await post('/api/auth/login', { password: 'nope' });
    expect((await post('/api/auth/login', { password: 'secret12' })).statusCode).toBe(429);

    let now = 1_700_000_000_000;
    const app2 = await createApp({ ...loadConfig({ DB_PATH: ':memory:' }), now: () => now });
    const login = (password: string, remoteAddress?: string) =>
      app2.fastify.inject({ method: 'POST', url: '/api/auth/login', payload: { password }, remoteAddress });
    try {
      await app2.fastify.inject({ method: 'POST', url: '/api/auth/setup', payload: { name: 'Cô Lan', password: 'secret12' } });
      // Same address as the locked one above, different app.
      expect((await login('secret12')).statusCode).toBe(200);
      expect(app2.deps.loginLocks.size).toBe(0);
      await login('nope');
      expect((await login('secret12')).statusCode).toBe(200);
      expect(app2.deps.loginLocks.size).toBe(0);

      for (let i = 0; i < 5; i++) await login('nope', '192.168.1.50');
      await login('nope', '192.168.1.51');
      expect([...app2.deps.loginLocks.keys()]).toEqual(['192.168.1.50', '192.168.1.51']);
      now += 30_000; // the lock on .50 is over; the single miss of .51 is still remembered
      await login('nope', '192.168.1.52');
      expect([...app2.deps.loginLocks.keys()]).toEqual(['192.168.1.51', '192.168.1.52']);
      now += 10 * 60_000; // stale misses are forgotten too
      await login('nope', '192.168.1.53');
      expect([...app2.deps.loginLocks.keys()]).toEqual(['192.168.1.53']);
    } finally {
      await app2.close();
    }
  });

  it('A9: loopback and own addresses are recognised in every spelling', () => {
    const own = { en0: [{ address: '192.168.1.20' }, { address: 'fe80::1c2d:3e4f:5a6b:7c8d' }] } as unknown as NodeJS.Dict<
      NetworkInterfaceInfo[]
    >;
    for (const ip of ['127.0.0.1', '127.5.6.7', '::1', '::ffff:127.0.0.1', '::FFFF:127.9.9.9', '192.168.1.20',
      '::ffff:192.168.1.20', 'fe80::1c2d:3e4f:5a6b:7c8d%en0']) {
      expect(isLocalAddress(ip, own), ip).toBe(true);
    }
    for (const ip of ['192.168.1.21', '::ffff:192.168.1.21', '128.0.0.1', '1127.0.0.1', '127.0.0.1.evil', 'fe80::2%en0', '']) {
      expect(isLocalAddress(ip, own), ip).toBe(false);
    }
  });

  it('A10: the sid cookie lives as long as the absolute session lifetime', async () => {
    const res = await post('/api/auth/setup', { name: 'Cô Lan', password: 'secret12' });
    expect(String(res.headers['set-cookie'])).toMatch(/Max-Age=604800/);
    const login = await post('/api/auth/login', { password: 'secret12' });
    expect(String(login.headers['set-cookie'])).toMatch(/Max-Age=604800/);
  });

  it('A16: setup through a forwarding proxy is refused unless every hop is this machine', async () => {
    const viaProxy = (forwarded: string) =>
      app.fastify.inject({
        method: 'POST',
        url: '/api/auth/setup',
        payload: { name: 'Thầy Hùng', password: 'secret12' },
        headers: { 'x-forwarded-for': forwarded },
      });
    // The request itself arrives from the proxy on loopback; the header names who it was for.
    for (const forwarded of ['192.168.1.50', '127.0.0.1, 192.168.1.50', '192.168.1.50, ::1', 'unknown', '']) {
      const res = await viaProxy(forwarded);
      expect(res.statusCode, forwarded).toBe(403);
      expect(res.json()).toEqual({ error: 'forbidden_remote' });
    }
    expect(await me()).toMatchObject({ setupRequired: true });
    expect((await viaProxy('::1')).statusCode).toBe(200);
  });
});
