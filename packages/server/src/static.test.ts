import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './testing/testApp';

describe('serving the built client', () => {
  let dir: string;
  let t: TestApp;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), 'vedich-client-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<!doctype html><title>vedich-shell</title>');
    writeFileSync(join(dir, 'assets', 'app.js'), 'console.log("vedich");');
    t = await createTestApp({ clientDir: dir });
  });

  afterAll(async () => {
    await t.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it('serves index.html for / and every client route', async () => {
    for (const path of ['/', '/play', '/play?pin=123456', '/teacher', '/teacher/quiz/abc', '/screen/s1']) {
      const res = await fetch(t.url + path);
      expect(res.status, path).toBe(200);
      expect(res.headers.get('content-type'), path).toMatch(/^text\/html/);
      expect(await res.text(), path).toContain('vedich-shell');
    }
  });

  it('serves built assets with their content type', async () => {
    const res = await fetch(`${t.url}/assets/app.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toMatch(/javascript/);
    expect(await res.text()).toBe('console.log("vedich");');
  });

  it('answers unknown /api routes with a JSON 404, never the SPA', async () => {
    for (const [method, path] of [
      ['GET', '/api/unknown'],
      ['GET', '/api/quizzes/x/nope'],
      ['POST', '/api/unknown'],
      ['POST', '/play'],
    ]) {
      const res = await fetch(t.url + path, { method });
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(res.headers.get('content-type'), `${method} ${path}`).toMatch(/^application\/json/);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
  });

  it('without a client build every unknown route is a JSON 404', async () => {
    const bare = await createTestApp();
    try {
      const res = await fetch(`${bare.url}/play`);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    } finally {
      await bare.close();
    }
  });
  it('A13: a missing asset or file is a 404, never the app shell; HEAD works for client routes', async () => {
    for (const path of ['/assets/missing.js', '/assets/', '/favicon.ico', '/play/old-chunk.js?v=2', '/robots.txt']) {
      const res = await fetch(t.url + path);
      expect(res.status, path).toBe(404);
      expect(await res.json(), path).toEqual({ error: 'not_found' });
    }
    for (const path of ['/play', '/teacher/quiz/abc', '/']) {
      const head = await fetch(t.url + path, { method: 'HEAD' });
      expect(head.status, path).toBe(200);
      expect(head.headers.get('content-type'), path).toMatch(/^text\/html/);
      expect(await head.text(), path).toBe('');
    }
    expect((await fetch(`${t.url}/assets/missing.js`, { method: 'HEAD' })).status).toBe(404);
    expect((await fetch(`${t.url}/api/unknown`, { method: 'HEAD' })).status).toBe(404);
  });
  it('A15: every response forbids framing and content sniffing and sends no referrer', async () => {
    for (const [method, path] of [['GET', '/'], ['GET', '/play'], ['GET', '/assets/app.js'], ['GET', '/api/auth/me'],
      ['GET', '/api/quizzes'], ['GET', '/nope.png'], ['POST', '/api/auth/login']]) {
      const res = await fetch(t.url + path, { method });
      const where = `${method} ${path} ${res.status}`;
      expect(res.headers.get('x-frame-options'), where).toBe('DENY');
      expect(res.headers.get('content-security-policy'), where).toBe("frame-ancestors 'none'");
      expect(res.headers.get('x-content-type-options'), where).toBe('nosniff');
      expect(res.headers.get('referrer-policy'), where).toBe('no-referrer');
    }
  });
});
