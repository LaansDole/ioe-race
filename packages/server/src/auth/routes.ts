import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { SID_COOKIE } from './guard';
import { hashPassword, verifyPassword } from './password';

export const PASSWORD_MIN = 6;

const setupBody = z.object({ name: z.string().max(60), password: z.string().max(200) });
const loginBody = z.object({ password: z.string().max(200) });

function startSession(reply: FastifyReply, deps: AppDeps, teacherId: string): void {
  reply.setCookie(SID_COOKIE, deps.auth.create(teacherId), { httpOnly: true, sameSite: 'lax', path: '/' });
}

// ponytail: no login rate limit; the server is only reachable on the classroom LAN.
export function registerAuthRoutes(fastify: FastifyInstance, deps: AppDeps): void {
  fastify.get('/api/auth/me', async (request) => {
    const teacher = deps.teachers.get();
    const sid = request.cookies[SID_COOKIE];
    const authenticated = teacher !== null && sid !== undefined && deps.auth.get(sid) === teacher.id;
    return { setupRequired: teacher === null, authenticated, name: teacher && authenticated ? teacher.name : null };
  });

  fastify.post('/api/auth/setup', async (request, reply) => {
    const body = setupBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: 'bad_request' });
    if (deps.teachers.get()) return reply.code(409).send({ error: 'already_setup' });
    const name = body.data.name.normalize('NFC').replace(/\s+/g, ' ').trim();
    if (!name) return reply.code(400).send({ error: 'bad_name' });
    if ([...body.data.password].length < PASSWORD_MIN) return reply.code(400).send({ error: 'bad_password' });
    const passwordHash = await hashPassword(body.data.password);
    // Checked again: another setup may have finished while this one was hashing.
    if (deps.teachers.get()) return reply.code(409).send({ error: 'already_setup' });
    const teacher = deps.teachers.create(name, passwordHash);
    startSession(reply, deps, teacher.id);
    return { name: teacher.name };
  });

  fastify.post('/api/auth/login', async (request, reply) => {
    const body = loginBody.safeParse(request.body);
    if (!body.success) return reply.code(400).send({ error: 'bad_request' });
    const teacher = deps.teachers.get();
    if (!teacher || !(await verifyPassword(body.data.password, teacher.passwordHash))) {
      return reply.code(401).send({ error: 'bad_credentials' });
    }
    startSession(reply, deps, teacher.id);
    return { name: teacher.name };
  });

  fastify.post('/api/auth/logout', async (request, reply) => {
    const sid = request.cookies[SID_COOKIE];
    if (sid) deps.auth.destroy(sid);
    reply.clearCookie(SID_COOKIE, { path: '/' });
    return {};
  });
}
