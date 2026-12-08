import fastifyCookie from '@fastify/cookie';
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { requireAuth, sidFromCookieHeader } from './guard';
import { createAuthSessions } from './sessions';

describe('guard', () => {
  it('sidFromCookieHeader finds sid among other cookies', () => {
    expect(sidFromCookieHeader(undefined)).toBeNull();
    expect(sidFromCookieHeader('')).toBeNull();
    expect(sidFromCookieHeader('vedich.lang=vi; sid=abc123; theme=x')).toBe('abc123');
    expect(sidFromCookieHeader('xsid=nope')).toBeNull();
    expect(sidFromCookieHeader('sid=')).toBeNull();
  });

  it('requireAuth lets a live session through and answers 401 unauthenticated otherwise', async () => {
    const auth = createAuthSessions();
    const sid = auth.create('t1');
    const fastify = Fastify();
    await fastify.register(fastifyCookie);
    fastify.get('/private', { preHandler: requireAuth({ auth }) }, async () => ({ secret: 42 }));
    const call = (cookie?: string) =>
      fastify.inject({ method: 'GET', url: '/private', headers: cookie ? { cookie } : {} });

    expect((await call(`sid=${sid}`)).json()).toEqual({ secret: 42 });
    for (const cookie of [undefined, 'sid=forged']) {
      const res = await call(cookie);
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: 'unauthenticated' });
    }
    auth.destroy(sid);
    expect((await call(`sid=${sid}`)).statusCode).toBe(401);
    await fastify.close();
  });
});
