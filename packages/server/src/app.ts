import fastifyCookie from '@fastify/cookie';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import { registerAuthRoutes } from './auth/routes';
import { registerQuizRoutes } from './quiz/routes';
import { createAuthSessions, type AuthSessions } from './auth/sessions';
import type { AppConfig } from './config';
import { openDb, type Db } from './db/open';
import { createQuizRepo, type QuizRepo } from './db/quizRepo';
import { createTeacherRepo, type TeacherRepo } from './db/teacherRepo';

export interface AppDeps {
  config: AppConfig;
  db: Db;
  teachers: TeacherRepo;
  quizzes: QuizRepo;
  auth: AuthSessions;
}

export interface App {
  fastify: FastifyInstance;
  deps: AppDeps;
  close(): Promise<void>;
}

export async function createApp(config: AppConfig): Promise<App> {
  const db = openDb(config.dbPath);
  const deps: AppDeps = {
    config,
    db,
    teachers: createTeacherRepo(db),
    quizzes: createQuizRepo(db, config.now),
    auth: createAuthSessions(),
  };

  const fastify = Fastify({ logger: false });
  await fastify.register(fastifyCookie);

  // Every error leaves as { error: code }, never Fastify's default shape.
  fastify.setErrorHandler((error: FastifyError, _request, reply) => {
    const status = error.statusCode ?? 500;
    if (status < 500) return reply.code(status).send({ error: 'bad_request' });
    console.error(error);
    return reply.code(500).send({ error: 'internal' });
  });
  fastify.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: 'not_found' }));

  registerAuthRoutes(fastify, deps);
  registerQuizRoutes(fastify, deps);

  return {
    fastify,
    deps,
    async close() {
      await fastify.close();
      db.close();
    },
  };
}
