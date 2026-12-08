import { vi } from 'vitest';

export type MockInit = Omit<RequestInit, 'body'> & { body: unknown };
export type MockHandler = (init: MockInit) => unknown | Response | Promise<unknown | Response>;

/** Stubs global fetch. Keys are '<METHOD> <path?query>', e.g. 'GET /api/quizzes'. */
export function mockFetch(routes: Record<string, MockHandler>) {
  const calls: { key: string; body: unknown }[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.pathname + input.search : input.url;
    const key = `${(init.method ?? 'GET').toUpperCase()} ${url}`;
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ key, body });
    const handler = routes[key];
    if (!handler) return Response.json({ error: `unmocked ${key}` }, { status: 599 });
    const out = await handler({ ...init, body });
    return out instanceof Response ? out : Response.json(out);
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, calls };
}

export function jsonError(status: number, error: string, issues?: unknown[]): Response {
  return Response.json(issues ? { error, issues } : { error }, { status });
}
