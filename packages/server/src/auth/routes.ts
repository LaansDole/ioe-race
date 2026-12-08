import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { sidRoom } from '../race/sockets';
import { SID_COOKIE } from './guard';
import { AUTH_ABSOLUTE_TTL_MS } from './sessions';
import { hashPassword, verifyPassword } from './password';

export const PASSWORD_MIN = 6;

const setupBody = z.object({ name: z.string().max(60), password: z.string().max(200) });
const loginBody = z.object({ password: z.string().max(200) });

function startSession(reply: FastifyReply, deps: AppDeps, teacherId: string): void {
  reply.setCookie(SID_COOKIE, deps.auth.create(teacherId), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: AUTH_ABSOLUTE_TTL_MS / 1000,
  });
}

/**
 * Loopback, or one of this machine's own interface addresses: the teacher may open
 * the printed LAN URL (http://192.168.x.x:PORT/teacher) on the same laptop that runs
 * the server, and that connection's source address is the machine's own. No remote
 * device can complete a TCP handshake sourced from one of these addresses.
 */
export function isLocalAddress(
  ip: string,
  interfaces: NodeJS.Dict<NetworkInterfaceInfo[]> = networkInterfaces(),
): boolean {
  // '::ffff:a.b.c.d' is an IPv4 peer seen through a dual-stack socket; '%en0' is a link-local zone id.
  const address = ip.replace(/%.*$/, '').replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '');
  if (address === '::1' || /^127(?:\.\d{1,3}){3}$/.test(address)) return true;
  return address !== '' && Object.values(interfaces).some((list) => list?.some((a) => a.address === address));
}

/** The classroom LAN is the adversary: cap password guessing on the one teacher account.
 * ponytail: a fixed per-IP in-memory lockout, so one attacker cannot lock the teacher out;
 * per-IP backoff curves only if a proxy ever sits in front. */
const LOCK_AFTER_FAILURES = 5;
const LOCKOUT_MS = 30_000;
/** Misses that never reached a lockout are forgotten after this long. */
const FAILURE_MEMORY_MS = 10 * 60_000;

export interface LoginLock {
  failures: number;
  /** Password checks in flight; they count as misses until they return, so parallel guesses cannot outrun the lock. */
  pending: number;
  lockedUntil: number;
  lastFailureAt: number;
}

const lockSpent = (lock: LoginLock, now: number): boolean =>
  lock.pending === 0 &&
  now >= lock.lockedUntil &&
  (lock.failures === 0 || now - lock.lastFailureAt >= FAILURE_MEMORY_MS);

export function registerAuthRoutes(fastify: FastifyInstance, deps: AppDeps): void {
  fastify.get('/api/auth/me', async (request) => {
    const teacher = deps.teachers.get();
    const sid = request.cookies[SID_COOKIE];
    const authenticated = teacher !== null && sid !== undefined && deps.auth.get(sid) === teacher.id;
    return { setupRequired: teacher === null, authenticated, name: teacher && authenticated ? teacher.name : null };
  });

  fastify.post('/api/auth/setup', async (request, reply) => {
    // First run is a race for the only teacher account, and every student is on
    // this LAN: only the machine running the server may claim it.
    // Behind a forwarding proxy (the Vite dev server) request.ip is the proxy on loopback:
    // every hop it reports must be this machine too. A direct remote caller cannot gain
    // anything by sending the header, because request.ip is still checked.
    const forwarded = request.headers['x-forwarded-for'];
    const hops = forwarded === undefined ? [] : String(forwarded).split(',');
    if (!isLocalAddress(request.ip) || !hops.every((hop) => isLocalAddress(hop.trim()))) {
      return reply.code(403).send({ error: 'forbidden_remote' });
    }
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
    const locks = deps.loginLocks;
    const now = deps.config.now();
    for (const [ip, old] of locks) if (lockSpent(old, now)) locks.delete(ip);
    const lock = locks.get(request.ip) ?? { failures: 0, pending: 0, lockedUntil: 0, lastFailureAt: 0 };
    if (now < lock.lockedUntil || lock.failures + lock.pending >= LOCK_AFTER_FAILURES) {
      return reply.code(429).send({ error: 'locked' });
    }
    // Reserved before the first await: the slot is taken while the hash is being checked.
    lock.pending += 1;
    locks.set(request.ip, lock);
    const teacher = deps.teachers.get();
    const ok = teacher !== null && (await verifyPassword(body.data.password, teacher.passwordHash));
    lock.pending -= 1;
    if (ok) {
      lock.failures = 0;
    } else {
      lock.failures += 1;
      lock.lastFailureAt = now;
      if (lock.failures >= LOCK_AFTER_FAILURES) {
        lock.lockedUntil = now + LOCKOUT_MS;
        lock.failures = 0;
      }
    }
    if (lockSpent(lock, now)) locks.delete(request.ip);
    if (!teacher || !ok) return reply.code(401).send({ error: 'bad_credentials' });
    startSession(reply, deps, teacher.id);
    return { name: teacher.name };
  });

  fastify.post('/api/auth/logout', async (request, reply) => {
    const sid = request.cookies[SID_COOKIE];
    if (sid) {
      deps.auth.destroy(sid);
      // Host rights end with the session: drop the race consoles this sid still has open.
      deps.io.in(sidRoom(sid)).disconnectSockets(true);
    }
    reply.clearCookie(SID_COOKIE, { path: '/' });
    return {};
  });
}
