import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';

/** Paths that belong to the server, never to the SPA. */
const SERVER_PATH = /^\/(?:api|socket\.io)(?:[/?]|$)/;

/**
 * Serves the Vite build at `clientDir` (when there is one) and installs the app's only
 * not-found handler: client routes such as /play or /teacher/quiz/:id fall back to
 * index.html (GET and HEAD); missing files (under /assets/ or with an extension) and everything else are a JSON 404 in the REST error shape.
 */
export async function registerClient(fastify: FastifyInstance, clientDir: string | null): Promise<void> {
  if (clientDir) {
    // Missing files call reply.callNotFound(), which lands in the handler below.
    await fastify.register(fastifyStatic, { root: clientDir });
  }
  fastify.setNotFoundHandler((request, reply) => {
    const path = request.url.split('?', 1)[0];
    // A missing build file must fail loudly: index.html served as a script or image hides a stale tab.
    const isFile = path.startsWith('/assets/') || /\.[^/]*$/.test(path);
    const readOnly = request.method === 'GET' || request.method === 'HEAD';
    if (clientDir && readOnly && !isFile && !SERVER_PATH.test(request.url)) {
      return reply.header('cache-control', 'no-cache').sendFile('index.html');
    }
    return reply.code(404).send({ error: 'not_found' });
  });
}
