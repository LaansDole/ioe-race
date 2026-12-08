import type { Quiz, QuizInput } from '@ioe-race/shared';
import { makeQuiz } from '@ioe-race/shared/testing';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useParams } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { fromQuiz } from './editorState';
import { jsonError, mockFetch, type MockHandler } from '../test/mockFetch';
import { renderApp } from '../test/render';
import { QuizEditorPage } from './QuizEditorPage';
import { TeacherLayout } from './TeacherLayout';

const authed = { setupRequired: false, authenticated: true, name: 'Cô Lan' };
const quiz: Quiz = { id: 'z1', title: 'Unit 3', createdAt: 0, updatedAt: 0, ...makeQuiz(5, 1) };

function HostProbe() {
  return <p>{`host ${useParams().id}`}</p>;
}

function show(routes: Record<string, MockHandler> = {}) {
  const mock = mockFetch({
    'GET /api/auth/me': () => authed,
    'GET /api/quizzes/z1': () => quiz,
    'GET /api/quizzes/z1/validate': () => ({ errors: [], warnings: [] }),
    ...routes,
  });
  renderApp(
    <Routes>
      <Route path="/teacher/login" element={<p>login page</p>} />
      <Route path="/teacher" element={<TeacherLayout />}>
        <Route index element={<p>list page</p>} />
        <Route path="quiz/:id" element={<QuizEditorPage />} />
        <Route path="session/:id" element={<HostProbe />} />
      </Route>
    </Routes>,
    { route: '/teacher/quiz/z1' },
  );
  return mock;
}

const status = () => screen.getByTestId('editor-save-status');

describe('QuizEditorPage', () => {
  it('loads the quiz into barrier and question fields with backups collapsed', async () => {
    const user = userEvent.setup();
    show();
    expect(await screen.findByTestId('editor-title')).toHaveValue('Unit 3');
    expect(screen.getByTestId('editor-race-limit')).toHaveValue(10);
    expect(screen.getByTestId('editor-penalty')).toHaveValue(5);
    expect(screen.getByTestId('editor-barrier-count')).toHaveValue(null);
    for (let b = 0; b < 5; b++) expect(screen.getByTestId(`barrier-${b}`)).toBeInTheDocument();
    expect(screen.getByTestId('q-0-p-type')).toHaveValue('mc');
    expect(screen.getByTestId('q-0-p-timer')).toHaveValue(30);
    expect(screen.getByTestId('q-0-p-opt-1')).toHaveValue('Option b of q0');
    expect(screen.getByTestId('q-0-p-opt-1-correct')).toBeChecked();
    expect(screen.getByTestId('q-1-p-tf-true')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('q-1-p-tf-false')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('q-2-p-accepted')).toHaveValue('SECRET-q2');
    expect(screen.getByTestId('q-3-p-order')).toHaveValue('q3-one q3-two q3-three');
    expect(screen.queryByTestId('q-0-p-delete')).toBeNull();
    expect(status()).toHaveAttribute('data-state', 'saved');
    expect(await within(screen.getByTestId('editor-issues')).findByText('Sẵn sàng tổ chức đua.')).toBeInTheDocument();

    expect(screen.queryByTestId('q-0-b0-prompt')).toBeNull();
    await user.click(screen.getByTestId('barrier-0-backups-toggle'));
    expect(screen.getByTestId('barrier-0-backups-toggle')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('q-0-b0-prompt')).toHaveValue('True or false (q0b0)');
  });

  it('edits mark the quiz unsaved; save PUTs the draft, rechecks issues and returns to saved', async () => {
    const user = userEvent.setup();
    const { calls } = show({ 'PUT /api/quizzes/z1': () => quiz });
    const title = await screen.findByTestId('editor-title');
    await user.clear(title);
    await user.type(title, 'Unit 3B');
    const limit = screen.getByTestId('editor-race-limit');
    await user.clear(limit);
    await user.type(limit, '15');
    expect(status()).toHaveAttribute('data-state', 'dirty');

    await user.click(screen.getByTestId('editor-save'));
    await waitFor(() => expect(status()).toHaveAttribute('data-state', 'saved'));
    const body = calls.find((c) => c.key === 'PUT /api/quizzes/z1')!.body as QuizInput;
    expect(body.title).toBe('Unit 3B');
    expect(body.settings.raceLimitS).toBe(900);
    expect(body.questions).toHaveLength(10);
    expect(body.questions[0]).toMatchObject({ id: 'q0', barrierIndex: 0, isBackup: false });
    expect(calls.filter((c) => c.key === 'GET /api/quizzes/z1/validate')).toHaveLength(2);
  });

  it('a failed save shows the error state', async () => {
    const user = userEvent.setup();
    show({ 'PUT /api/quizzes/z1': () => jsonError(500, 'internal') });
    await user.type(await screen.findByTestId('q-0-p-prompt'), ' now');
    await user.click(screen.getByTestId('editor-save'));
    await waitFor(() => expect(status()).toHaveAttribute('data-state', 'error'));
    expect(status()).toHaveTextContent('Lưu không được. Thử lại.');
  });

  it('lists validation errors and warnings with their barrier', async () => {
    show({
      'GET /api/quizzes/z1/validate': () => ({
        errors: [{ code: 'too_few_barriers' }],
        warnings: [{ code: 'no_backups', barrierIndex: 2 }],
      }),
    });
    const panel = await screen.findByTestId('editor-issues');
    const error = await within(panel).findByTestId('issue-too_few_barriers');
    expect(error).toHaveTextContent('Thêm rào chắn cho đủ ít nhất 5.');
    expect(error).toHaveAttribute('data-kind', 'error');
    const warning = within(panel).getByTestId('issue-no_backups');
    expect(warning).toHaveAttribute('data-kind', 'warning');
    expect(within(warning).getByRole('link', { name: 'Rào chắn 3' })).toHaveAttribute('href', '#barrier-2');
  });

  it('reorders, adds and deletes barriers, switches a type and manages backups', async () => {
    const user = userEvent.setup();
    show();
    await user.click(await screen.findByTestId('barrier-0-down'));
    expect(screen.getByTestId('q-0-p-prompt')).toHaveValue('True or false (q1)');
    expect(screen.getByTestId('q-1-p-prompt')).toHaveValue('Choose (q0)');
    expect(screen.getByTestId('barrier-0-up')).toBeDisabled();
    expect(screen.getByTestId('barrier-4-down')).toBeDisabled();

    await user.click(screen.getByTestId('editor-add-barrier'));
    expect(screen.getByTestId('q-5-p-type')).toHaveValue('mc');
    expect(screen.getByTestId('q-5-p-opt-3')).toHaveValue('');
    await user.click(screen.getByTestId('barrier-5-delete'));
    await user.click(screen.getByTestId('confirm-ok'));
    expect(screen.queryByTestId('barrier-5')).toBeNull();

    await user.selectOptions(screen.getByTestId('q-2-p-type'), 'order');
    expect(screen.getByTestId('q-2-p-order')).toHaveValue('');
    expect(screen.queryByTestId('q-2-p-accepted')).toBeNull();

    await user.click(screen.getByTestId('barrier-2-add-backup'));
    expect(screen.getByTestId('q-2-b1-prompt')).toHaveValue('');
    await user.click(screen.getByTestId('q-2-b1-delete'));
    expect(screen.queryByTestId('q-2-b1-prompt')).toBeNull();
    expect(status()).toHaveAttribute('data-state', 'dirty');
  });

  it('host shows the blocking issues of an invalid quiz, then opens the host screen once it is valid', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    show({
      'POST /api/sessions': () =>
        ++attempts === 1
          ? jsonError(409, 'quiz_invalid', [{ code: 'mc_no_answer', barrierIndex: 0, questionId: 'q0' }])
          : { sessionId: 's1', pin: '123456' },
    });
    await user.click(await screen.findByTestId('editor-host'));
    const panel = screen.getByTestId('editor-issues');
    expect(await within(panel).findByTestId('issue-mc_no_answer')).toHaveTextContent('Chọn đáp án đúng.');
    expect(panel).toHaveTextContent('Bộ câu hỏi chưa đủ điều kiện để đua. Sửa các mục bên dưới.');

    await user.click(screen.getByTestId('editor-host'));
    expect(await screen.findByText('host s1')).toBeInTheDocument();
  });

  it('asks before an in-app navigation drops unsaved edits; a clean editor leaves at once (B1)', async () => {
    const user = userEvent.setup();
    show();
    await user.type(await screen.findByTestId('editor-title'), ' B');
    await user.click(screen.getByText('Về danh sách'));
    expect(screen.getByRole('dialog')).toHaveTextContent('Rời trang mà chưa lưu?');
    await user.click(screen.getByTestId('confirm-cancel'));
    expect(screen.getByTestId('editor-title')).toHaveValue('Unit 3 B');

    await user.click(screen.getByTestId('nav-quizzes'));
    await user.click(screen.getByTestId('confirm-ok'));
    expect(await screen.findByText('list page')).toBeInTheDocument();
  });

  it('asks before logout drops unsaved edits (B1)', async () => {
    const user = userEvent.setup();
    const { calls } = show({ 'POST /api/auth/logout': () => ({}) });
    await user.type(await screen.findByTestId('editor-title'), ' B');
    await user.click(screen.getByTestId('nav-logout'));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(calls.map((c) => c.key)).not.toContain('POST /api/auth/logout');
    await user.click(screen.getByTestId('confirm-cancel'));
    expect(screen.getByTestId('editor-title')).toHaveValue('Unit 3 B');
    await user.click(screen.getByTestId('nav-logout'));
    await user.click(screen.getByTestId('confirm-ok'));
    expect(await screen.findByText('login page')).toBeInTheDocument();
  });

  it('Host is disabled while a save is in flight (B3)', async () => {
    const user = userEvent.setup();
    let release!: () => void;
    show({ 'PUT /api/quizzes/z1': () => new Promise((resolve) => (release = () => resolve(quiz))) });
    await user.type(await screen.findByTestId('editor-title'), ' B');
    await user.click(screen.getByTestId('editor-save'));
    expect(screen.getByTestId('editor-host')).toBeDisabled();
    expect(screen.getByTestId('editor-save')).toBeDisabled();
    release();
    await waitFor(() => expect(status()).toHaveAttribute('data-state', 'saved'));
    expect(screen.getByTestId('editor-host')).toBeEnabled();
  });

  it('caps prompt, fill and order input at the server limits and names the save error (B4)', async () => {
    const user = userEvent.setup();
    show({ 'PUT /api/quizzes/z1': () => jsonError(413, 'too_large') });
    expect(await screen.findByTestId('q-0-p-prompt')).toHaveAttribute('maxLength', '1000');
    const accepted = screen.getByTestId('q-2-p-accepted');
    await user.clear(accepted);
    await user.click(accepted);
    await user.paste(Array.from({ length: 25 }, (_, i) => `a${i}`).join('\n') + '\n' + 'x'.repeat(250));
    const lines = (accepted as HTMLTextAreaElement).value.split('\n');
    expect(lines).toHaveLength(20);
    await user.clear(accepted);
    await user.paste('x'.repeat(250));
    expect((accepted as HTMLTextAreaElement).value).toHaveLength(200);

    const order = screen.getByTestId('q-3-p-order');
    await user.clear(order);
    await user.click(order);
    await user.paste(Array.from({ length: 12 }, () => 'a b').join('\n'));
    expect((order as HTMLTextAreaElement).value.split('\n')).toHaveLength(10);
    await user.clear(order);
    await user.paste(Array.from({ length: 45 }, (_, i) => `w${i}`).join(' ') + ' ' + 'y'.repeat(120));
    expect((order as HTMLTextAreaElement).value.split(' ')).toHaveLength(40);
    await user.clear(order);
    await user.paste('y'.repeat(120) + ' z');
    expect((order as HTMLTextAreaElement).value).toBe('y'.repeat(100) + ' z');

    await user.click(screen.getByTestId('editor-save'));
    expect(await screen.findByText('Nội dung gửi lên quá lớn. Chia nhỏ rồi thử lại.')).toBeInTheDocument();
  });

  it('stashes unsaved edits for this tab and clears the stash once saved (B2)', async () => {
    const user = userEvent.setup();
    show({ 'PUT /api/quizzes/z1': () => quiz });
    await user.type(await screen.findByTestId('editor-title'), ' B');
    await waitFor(() => expect(sessionStorage.getItem('vedich.draft.z1')).toContain('Unit 3 B'));
    await user.click(screen.getByTestId('editor-save'));
    await waitFor(() => expect(status()).toHaveAttribute('data-state', 'saved'));
    expect(sessionStorage.getItem('vedich.draft.z1')).toBeNull();
  });

  it('offers to restore a stash newer than the server copy; discard drops it (B2)', async () => {
    const user = userEvent.setup();
    const stash = () =>
      sessionStorage.setItem('vedich.draft.z1', JSON.stringify({ at: 5, draft: { ...fromQuiz(quiz), title: 'Unit 3 lost' } }));
    stash();
    show();
    expect(await screen.findByRole('dialog')).toHaveTextContent('Khôi phục thay đổi chưa lưu?');
    await user.click(screen.getByTestId('confirm-ok'));
    expect(screen.getByTestId('editor-title')).toHaveValue('Unit 3 lost');
    expect(status()).toHaveAttribute('data-state', 'dirty');
    cleanup();

    stash();
    show();
    await screen.findByRole('dialog');
    await user.click(screen.getByTestId('confirm-cancel'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('editor-title')).toHaveValue('Unit 3');
    expect(sessionStorage.getItem('vedich.draft.z1')).toBeNull();
  });

  it('ignores a stash older than the server copy (B2)', async () => {
    sessionStorage.setItem('vedich.draft.z1', JSON.stringify({ at: 5, draft: { ...fromQuiz(quiz), title: 'old' } }));
    show({ 'GET /api/quizzes/z1': () => ({ ...quiz, updatedAt: 10 }) });
    expect(await screen.findByTestId('editor-title')).toHaveValue('Unit 3');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sessionStorage.getItem('vedich.draft.z1')).toBeNull();
  });
});
