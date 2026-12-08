import type { QuizSummary } from '@ioe-race/shared';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation, useParams } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { jsonError, mockFetch, type MockHandler } from '../test/mockFetch';
import { renderApp } from '../test/render';
import { QuizListPage } from './QuizListPage';

const authed = { setupRequired: false, authenticated: true, name: 'Cô Lan' };

const summary = (id: string, title: string): QuizSummary => ({
  id,
  title,
  barrierCount: 10,
  questionCount: 18,
  updatedAt: Date.UTC(2026, 11, 8, 3, 0),
});

function EditorProbe() {
  const { id } = useParams();
  const state = useLocation().state as { hostBlocked?: boolean } | null;
  return <p>{`editor ${id}${state?.hostBlocked ? ' blocked' : ''}`}</p>;
}

function HostProbe() {
  return <p>{`host ${useParams().id}`}</p>;
}

function show(routes: Record<string, MockHandler>) {
  const mock = mockFetch({ 'GET /api/auth/me': () => authed, ...routes });
  renderApp(
    <Routes>
      <Route path="/teacher" element={<QuizListPage />} />
      <Route path="/teacher/quiz/:id" element={<EditorProbe />} />
      <Route path="/teacher/session/:id" element={<HostProbe />} />
    </Routes>,
    { route: '/teacher' },
  );
  return mock;
}

describe('QuizListPage', () => {
  it('shows quiz-list-empty and the import link when there are no quizzes', async () => {
    show({ 'GET /api/quizzes': () => [] });
    expect(await screen.findByTestId('quiz-list-empty')).toHaveTextContent(
      'Chưa có bộ câu hỏi nào. Tạo mới hoặc nhập từ bảng tính.',
    );
    expect(screen.getByTestId('quiz-import-link')).toHaveAttribute('href', '/teacher/import');
  });

  it('lists each quiz with its title, counts, edit link and export download', async () => {
    show({ 'GET /api/quizzes': () => [summary('q1', 'Unit 3'), summary('q2', 'Unit 4')] });
    const row = await screen.findByTestId('quiz-row-q1');
    expect(screen.getByTestId('quiz-title-q1')).toHaveTextContent('Unit 3');
    expect(within(row).getByText('10')).toBeInTheDocument();
    expect(within(row).getByText('18')).toBeInTheDocument();
    expect(screen.getByTestId('quiz-edit-q1')).toHaveAttribute('href', '/teacher/quiz/q1');
    expect(screen.getByTestId('quiz-export-q1')).toHaveAttribute('href', '/api/quizzes/q1/export');
    expect(screen.getByTestId('quiz-export-q1')).toHaveAttribute('download');
    expect(screen.getByTestId('quiz-row-q2')).toBeInTheDocument();
  });

  it('creates a quiz and opens it in the editor', async () => {
    const user = userEvent.setup();
    const { calls } = show({
      'GET /api/quizzes': () => [],
      'POST /api/quizzes': () => ({ id: 'q7' }),
    });
    await user.type(await screen.findByTestId('quiz-new-title'), '  Unit 5  ');
    await user.click(screen.getByTestId('quiz-new-submit'));
    expect(await screen.findByText('editor q7')).toBeInTheDocument();
    expect(calls.find((c) => c.key === 'POST /api/quizzes')?.body).toEqual({ title: 'Unit 5' });
  });

  it('duplicates a quiz and reloads the list', async () => {
    const user = userEvent.setup();
    let list = [summary('q1', 'Unit 3')];
    show({
      'GET /api/quizzes': () => list,
      'POST /api/quizzes/q1/duplicate': () => {
        list = [summary('q9', 'Unit 3 (bản sao)'), ...list];
        return { id: 'q9' };
      },
    });
    await user.click(await screen.findByTestId('quiz-duplicate-q1'));
    expect(await screen.findByTestId('quiz-title-q9')).toHaveTextContent('Unit 3 (bản sao)');
  });

  it('delete asks first: cancel keeps the row, confirm removes it', async () => {
    const user = userEvent.setup();
    const { calls } = show({
      'GET /api/quizzes': () => [summary('q1', 'Unit 3')],
      'DELETE /api/quizzes/q1': () => ({}),
    });
    await user.click(await screen.findByTestId('quiz-delete-q1'));
    expect(screen.getByRole('dialog', { name: 'Xóa “Unit 3”?' })).toBeInTheDocument();
    await user.click(screen.getByTestId('confirm-cancel'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls.some((c) => c.key === 'DELETE /api/quizzes/q1')).toBe(false);

    await user.click(screen.getByTestId('quiz-delete-q1'));
    await user.click(screen.getByTestId('confirm-ok'));
    await waitFor(() => expect(screen.queryByTestId('quiz-row-q1')).toBeNull());
    expect(calls.some((c) => c.key === 'DELETE /api/quizzes/q1')).toBe(true);
  });

  it('host opens the host screen, or the editor when the quiz is not ready', async () => {
    const user = userEvent.setup();
    const routes: Record<string, MockHandler> = {
      'GET /api/quizzes': () => [summary('q1', 'Unit 3'), summary('q2', 'Draft')],
      'POST /api/sessions': (init) =>
        (init.body as { quizId: string }).quizId === 'q1'
          ? { sessionId: 's1', pin: '123456' }
          : jsonError(409, 'quiz_invalid', [{ code: 'too_few_barriers' }]),
    };
    show(routes);
    await user.click(await screen.findByTestId('quiz-host-q2'));
    expect(await screen.findByText('editor q2 blocked')).toBeInTheDocument();

    cleanup();
    show(routes);
    await user.click(await screen.findByTestId('quiz-host-q1'));
    expect(await screen.findByText('host s1')).toBeInTheDocument();
  });

  it('an error banner clears when the next action starts (B6)', async () => {
    const user = userEvent.setup();
    show({
      'GET /api/quizzes': () => [summary('q1', 'Unit 3')],
      'POST /api/quizzes/q1/duplicate': () => jsonError(500, 'internal'),
      'DELETE /api/quizzes/q1': () => ({}),
    });
    await user.click(await screen.findByTestId('quiz-duplicate-q1'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Máy chủ gặp lỗi. Thử lại.');
    await user.click(screen.getByTestId('quiz-delete-q1'));
    await user.click(screen.getByTestId('confirm-ok'));
    await waitFor(() => expect(screen.queryByTestId('quiz-row-q1')).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
