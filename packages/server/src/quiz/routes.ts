import { quizInputSchema, validateQuizForHosting, type Quiz, type QuizInput } from '@ioe-race/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AppDeps } from '../app';
import { requireAuth } from '../auth/guard';
import { DEFAULT_QUIZ_TITLE } from '../db/quizRepo';
import { parseImport } from '../import/parse';

type ById = { Params: { id: string } };

const titleBody = z.object({ title: z.string().max(200) });
const importBody = z.object({
  format: z.enum(['csv', 'json']),
  text: z.string(),
  title: z.string().max(200).optional(),
});
const NOT_FOUND = { error: 'not_found' };
/** A whole quiz travels in one body (import, save): 2 MiB instead of Fastify's 1 MiB default. */
const QUIZ_BODY = { bodyLimit: 2 * 1024 * 1024 };
const BAD_REQUEST = { error: 'bad_request' };

/** The export file: QuizInput without question ids (import regenerates them anyway). */
export function toExport(quiz: Quiz): QuizInput {
  return {
    title: quiz.title,
    settings: quiz.settings,
    questions: quiz.questions.map(({ id: _id, ...question }) => question),
  };
}

export function registerQuizRoutes(fastify: FastifyInstance, deps: AppDeps): void {
  void fastify.register(async (scope) => {
    scope.addHook('preHandler', requireAuth(deps));

    scope.get('/api/quizzes', async () => deps.quizzes.list());

    scope.post('/api/quizzes', async (request, reply) => {
      const body = titleBody.safeParse(request.body);
      if (!body.success) return reply.code(400).send(BAD_REQUEST);
      return deps.quizzes.create(body.data.title.trim() || DEFAULT_QUIZ_TITLE);
    });

    scope.get<ById>('/api/quizzes/:id', async (request, reply) => {
      return deps.quizzes.get(request.params.id) ?? reply.code(404).send(NOT_FOUND);
    });

    scope.put<ById>('/api/quizzes/:id', QUIZ_BODY, async (request, reply) => {
      const body = quizInputSchema.safeParse(request.body);
      if (!body.success) return reply.code(400).send(BAD_REQUEST);
      return deps.quizzes.replace(request.params.id, body.data) ?? reply.code(404).send(NOT_FOUND);
    });

    scope.delete<ById>('/api/quizzes/:id', async (request, reply) => {
      return deps.quizzes.remove(request.params.id) ? {} : reply.code(404).send(NOT_FOUND);
    });

    scope.post<ById>('/api/quizzes/:id/duplicate', async (request, reply) => {
      return deps.quizzes.duplicate(request.params.id) ?? reply.code(404).send(NOT_FOUND);
    });

    scope.get<ById>('/api/quizzes/:id/validate', async (request, reply) => {
      const quiz = deps.quizzes.get(request.params.id);
      return quiz ? validateQuizForHosting(quiz) : reply.code(404).send(NOT_FOUND);
    });

    scope.get<ById>('/api/quizzes/:id/export', async (request, reply) => {
      const quiz = deps.quizzes.get(request.params.id);
      if (!quiz) return reply.code(404).send(NOT_FOUND);
      const name = encodeURIComponent(quiz.title || 've-dich-quiz');
      return reply
        .header('content-type', 'application/json; charset=utf-8')
        .header('content-disposition', `attachment; filename="ve-dich-quiz.json"; filename*=UTF-8''${name}.json`)
        .send(JSON.stringify(toExport(quiz), null, 2));
    });

    scope.post('/api/quizzes/import', QUIZ_BODY, async (request, reply) => {
      const body = importBody.safeParse(request.body);
      if (!body.success) return reply.code(400).send(BAD_REQUEST);
      const result = parseImport(body.data.format, body.data.text, body.data.title);
      if (!result.ok) return reply.code(400).send({ error: 'import_failed', issues: result.issues });
      return deps.quizzes.createFromInput(result.quiz);
    });
  });
}
