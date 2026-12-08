import { describe, expect, it, vi } from 'vitest';
import { jsonError, mockFetch } from '../test/mockFetch';
import { api, ApiError, UNAUTHENTICATED_EVENT } from './client';

describe('api client', () => {
  it('sends JSON with same-origin credentials, and nothing extra when there is no body', async () => {
    const { fetch } = mockFetch({
      'PUT /api/quizzes/q1': (init) => ({ id: 'q1', echoed: init.body }),
      'POST /api/auth/logout': () => ({}),
    });

    await expect(api.put('/api/quizzes/q1', { title: 'Unit 3' })).resolves.toEqual({
      id: 'q1',
      echoed: { title: 'Unit 3' },
    });
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Unit 3' }),
    });

    await api.post('/api/auth/logout');
    const init = fetch.mock.calls[1][1] as RequestInit;
    expect(init.method).toBe('POST');
    expect(init.body).toBeUndefined();
    expect(init.headers).toBeUndefined();
  });

  it('turns an error body into an ApiError with status, code and issues', async () => {
    mockFetch({ 'POST /api/sessions': () => jsonError(409, 'quiz_invalid', [{ code: 'too_few_barriers' }]) });
    const err = await api.post('/api/sessions', { quizId: 'q1' }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 409, code: 'quiz_invalid', issues: [{ code: 'too_few_barriers' }] });
  });

  it('maps a network failure to status 0 and code network', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );
    await expect(api.get('/api/quizzes')).rejects.toMatchObject({ status: 0, code: 'network' });
  });

  it('announces a 401 outside /api/auth/ only', async () => {
    mockFetch({
      'GET /api/quizzes': () => jsonError(401, 'unauthenticated'),
      'POST /api/auth/login': () => jsonError(401, 'bad_credentials'),
    });
    const heard = vi.fn();
    window.addEventListener(UNAUTHENTICATED_EVENT, heard);
    await api.post('/api/auth/login', { password: 'nope' }).catch(() => undefined);
    expect(heard).not.toHaveBeenCalled();
    await api.get('/api/quizzes').catch(() => undefined);
    expect(heard).toHaveBeenCalledOnce();
    window.removeEventListener(UNAUTHENTICATED_EVENT, heard);
  });
});
