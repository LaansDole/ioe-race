import type { Quiz, QuizSettings } from '@ioe-race/shared';
import { makeQuiz } from '@ioe-race/shared/testing';
import { createApp, type App } from '../app';
import { loadConfig, type AppConfig } from '../config';

export const TEST_TEACHER = { name: 'Cô Lan', password: 'secret12' } as const;

export interface TestApp {
  app: App;
  /** e.g. http://127.0.0.1:53411 */
  url: string;
  /** `sid=<hex>`, ready for a `cookie` header. */
  cookie: string;
  close(): Promise<void>;
}

export async function createTestApp(overrides: Partial<AppConfig> = {}): Promise<TestApp> {
  const config: AppConfig = {
    ...loadConfig({ DB_PATH: ':memory:' }),
    host: '127.0.0.1',
    port: 0,
    countdownMs: 30,
    tickMs: 20,
    clientDir: null,
    ...overrides,
  };
  const app = await createApp(config);
  const url = await app.fastify.listen({ host: config.host, port: config.port });
  const res = await app.fastify.inject({ method: 'POST', url: '/api/auth/setup', payload: TEST_TEACHER });
  const sid = res.cookies.find((c) => c.name === 'sid');
  if (res.statusCode !== 200 || !sid) throw new Error(`test teacher setup failed: ${res.statusCode} ${res.body}`);
  return { app, url, cookie: `sid=${sid.value}`, close: () => app.close() };
}

/** Stores makeQuiz(...) as a quiz. Ids are regenerated: read answers from the returned Quiz. */
export function seedQuiz(
  app: App,
  barriers = 5,
  backupsPerBarrier = 1,
  settings: Partial<QuizSettings> = {},
): Quiz {
  return app.deps.quizzes.createFromInput({ title: 'Ôn tập Unit 3', ...makeQuiz(barriers, backupsPerBarrier, settings) });
}
