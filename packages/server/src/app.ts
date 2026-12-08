import fastifyCookie from '@fastify/cookie';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { Server } from 'socket.io';
import { registerAuthRoutes, type LoginLock } from './auth/routes';
import { registerQuizRoutes } from './quiz/routes';
import { createAuthSessions, type AuthSessions } from './auth/sessions';
import type { AppConfig } from './config';
import { openDb, type Db } from './db/open';
import { createQuizRepo, type QuizRepo } from './db/quizRepo';
import { createSessionRepo } from './db/sessionRepo';
import { createTeacherRepo, type TeacherRepo } from './db/teacherRepo';
import { SessionManager } from './race/manager';
import { registerSessionRoutes } from './race/routes';
import { attachSockets } from './race/sockets';
import { registerClient } from './static';

export interface AppDeps {
  config: AppConfig;
  db: Db;
  teachers: TeacherRepo;
  quizzes: QuizRepo;
  auth: AuthSessions;
  /** Login lockouts by remote address; owned by this app, not the module. */
  loginLocks: Map<string, LoginLock>;
  sessions: SessionManager;
  io: Server;
}

export interface App {
  fastify: FastifyInstance;
  deps: AppDeps;
  io: Server;
  sessions: SessionManager;
  close(): Promise<void>;
}

export async function createApp(config: AppConfig): Promise<App> {
  const db = openDb(config.dbPath);
  const fastify = Fastify({ logger: false });
  const quizzes = createQuizRepo(db, config.now);

  // Socket.IO shares Fastify's HTTP server; createApp never listens, so this is before listen().
  const io = new Server(fastify.server, { serveClient: false });
  const sessions = new SessionManager({
    config,
    repo: createSessionRepo(db, config.now),
    quizzes,
    outbox: {
      emit: (room, event, payload) => io.to(room).emit(event, payload),
      disconnect: (room) => io.in(room).disconnectSockets(),
    },
  });
  fastify.addHook('preClose', (done) => {
    io.local.disconnectSockets(true);
    done();
  });
  fastify.addHook('onClose', (_instance, done) => {
    sessions.close();
    void io.close();
    done();
  });

  const deps: AppDeps = {
    config,
    db,
    teachers: createTeacherRepo(db),
    quizzes,
    auth: createAuthSessions(config.now),
    loginLocks: new Map(),
    sessions,
    io,
  };

  await fastify.register(fastifyCookie);

  // On everything, the built client included: no page of this app may be framed by another origin on the LAN.
  fastify.addHook('onSend', async (_request, reply) => {
    reply.headers({
      'x-frame-options': 'DENY',
      'content-security-policy': "frame-ancestors 'none'",
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    });
  });

  // Every error leaves as { error: code }, never Fastify's default shape.
  fastify.setErrorHandler((error: FastifyError, _request, reply) => {
    const status = error.statusCode ?? 500;
    if (status === 413) return reply.code(413).send({ error: 'too_large' });
    if (status < 500) return reply.code(status).send({ error: 'bad_request' });
    console.error(error);
    return reply.code(500).send({ error: 'internal' });
  });
  await registerClient(fastify, config.clientDir);

  registerAuthRoutes(fastify, deps);
  registerQuizRoutes(fastify, deps);
  registerSessionRoutes(fastify, deps);
  attachSockets(io, deps);
  sessions.restore();

  return {
    fastify,
    deps,
    io,
    sessions,
    async close() {
      await fastify.close();
      db.close();
    },
  };
}
