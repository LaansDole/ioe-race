import type { FastifyReply, FastifyRequest } from 'fastify';
import type { AppDeps } from '../app';

export const SID_COOKIE = 'sid';

/** preHandler for every teacher-only route. */
export function requireAuth(deps: Pick<AppDeps, 'auth'>) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const sid = request.cookies[SID_COOKIE];
    if (!sid || !deps.auth.get(sid)) return reply.code(401).send({ error: 'unauthenticated' });
  };
}

/** For callers outside Fastify's request cycle, such as the Socket.IO handshake. sid is hex, so no decoding. */
export function sidFromCookieHeader(header: string | undefined): string | null {
  for (const part of (header ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === SID_COOKIE) return part.slice(eq + 1).trim() || null;
  }
  return null;
}
