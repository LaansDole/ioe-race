import type { FastifyInstance } from 'fastify';
import type { AppDeps } from '../app';
import { requireAuth } from '../auth/guard';
import { resultsCsv } from './csv';

type ById = { Params: { id: string } };

export function registerSessionRoutes(fastify: FastifyInstance, deps: AppDeps): void {
  const auth = { preHandler: requireAuth(deps) };
  const notFound = { error: 'not_found' };

  fastify.post('/api/sessions', auth, async (req, reply) => {
    const quizId = (req.body as { quizId?: unknown } | null)?.quizId;
    if (typeof quizId !== 'string') return reply.code(400).send({ error: 'bad_request' });
    const r = deps.sessions.create(quizId);
    if (r.ok) return { sessionId: r.sessionId, pin: r.pin };
    if (r.error === 'not_found') return reply.code(404).send(notFound);
    return reply.code(409).send({ error: 'quiz_invalid', issues: r.issues });
  });

  fastify.get<ById>('/api/sessions/:id', auth, async (req, reply) => {
    return deps.sessions.info(req.params.id) ?? reply.code(404).send(notFound);
  });

  fastify.get<ById>('/api/sessions/:id/results', auth, async (req, reply) => {
    return deps.sessions.results(req.params.id) ?? reply.code(404).send(notFound);
  });

  fastify.get<ById>('/api/sessions/:id/results.csv', auth, async (req, reply) => {
    const session = deps.sessions.get(req.params.id);
    const rows = deps.sessions.results(req.params.id);
    if (!session || !rows) return reply.code(404).send(notFound);
    return reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', `attachment; filename="ve-dich-${session.pin}.csv"`)
      .send(resultsCsv(rows));
  });
}
