import type { FastifyInstance } from 'fastify';

/** Listens, turning a busy port into one line a teacher can act on (Vietnamese first, then English). */
export async function listen(fastify: FastifyInstance, port: number, host: string): Promise<void> {
  try {
    await fastify.listen({ port, host });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw err;
    throw new Error(
      `Cổng ${port} đang được dùng bởi ứng dụng khác. Hãy chọn cổng khác bằng biến môi trường PORT (ví dụ PORT=3100). / ` +
        `Port ${port} is already in use by another app. Choose another one with the PORT environment variable (e.g. PORT=3100).`,
      { cause: err },
    );
  }
}
