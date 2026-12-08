import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';

/** Paths that belong to the server, never to the SPA. */
const SERVER_PATH = /^\/(?:api|socket\.io)(?:[/?]|$)/;

/**
 * Serves the Vite build at `clientDir` (when there is one) and installs the app's only
 * not-found handler: client routes such as /play or /teacher/quiz/:id fall back to
 * index.html; everything else is a JSON 404 in the REST error shape.
 */
export async function registerClient(fastify: FastifyInstance, clientDir: string | null): Promise<void> {
  if (clientDir) {
    // Missing files call reply.callNotFound(), which lands in the handler below.
    await fastify.register(fastifyStatic, { root: clientDir });
  }
  fastify.setNotFoundHandler((request, reply) => {
    if (clientDir && request.method === 'GET' && !SERVER_PATH.test(request.url)) {
      return reply.header('cache-control', 'no-cache').sendFile('index.html');
    }
    return reply.code(404).send({ error: 'not_found' });
  });
}
