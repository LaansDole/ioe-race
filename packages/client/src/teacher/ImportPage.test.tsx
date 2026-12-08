import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useParams } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { jsonError, mockFetch, type MockHandler } from '../test/mockFetch';
import { renderApp } from '../test/render';
import { ImportPage } from './ImportPage';

const authed = { setupRequired: false, authenticated: true, name: 'Cô Lan' };

function EditorProbe() {
  return <p>{`editor ${useParams().id}`}</p>;
}

function show(routes: Record<string, MockHandler>) {
  const mock = mockFetch({ 'GET /api/auth/me': () => authed, ...routes });
  renderApp(
    <Routes>
      <Route path="/teacher/import" element={<ImportPage />} />
      <Route path="/teacher/quiz/:id" element={<EditorProbe />} />
    </Routes>,
    { route: '/teacher/import' },
  );
  return mock;
}

const CSV = 'type\tprompt\toptions\tanswer\ttimer\nmc\tShe ___ to school.\tgo|goes|going\t2\t30\ntf\tThe sun is hot.\t\tđúng\t';
const JSON_TEXT = '{"title":"Unit 3","settings":{"raceLimitS":600,"penaltyS":5,"barrierCount":null},"questions":[]}';

describe('ImportPage', () => {
  it('imports pasted CSV with a title and opens the editor', async () => {
    const user = userEvent.setup();
    const { calls } = show({ 'POST /api/quizzes/import': () => ({ id: 'q5' }) });
    expect(await screen.findByTestId('import-format-csv')).toHaveAttribute('aria-pressed', 'true');
    await user.type(screen.getByTestId('import-title'), 'Unit 5');
    await user.click(screen.getByTestId('import-text'));
    await user.paste(CSV);
    await user.click(screen.getByTestId('import-submit'));
    expect(await screen.findByText('editor q5')).toBeInTheDocument();
    expect(calls.find((c) => c.key === 'POST /api/quizzes/import')?.body).toEqual({
      format: 'csv',
      text: CSV,
      title: 'Unit 5',
    });
  });

  it('lists failing rows with translated messages, grouped by row', async () => {
    const user = userEvent.setup();
    show({
      'POST /api/quizzes/import': () =>
        jsonError(400, 'import_failed', [
          { row: 5, code: 'orphan_backup' },
          { row: 2, code: 'bad_type' },
          { row: 2, code: 'bad_timer' },
        ]),
    });
    await user.click(await screen.findByTestId('import-text'));
    await user.paste(CSV);
    await user.click(screen.getByTestId('import-submit'));
    const list = await screen.findByTestId('import-errors');
    const items = list.querySelectorAll('[data-testid^="import-error-"]');
    expect([...items].map((li) => li.getAttribute('data-testid'))).toEqual(['import-error-2', 'import-error-5']);
    const row2 = screen.getByTestId('import-error-2');
    expect(row2).toHaveAttribute('data-codes', 'bad_type bad_timer');
    expect(row2).toHaveTextContent('Dòng 2');
    expect(row2).toHaveTextContent('Ghi type là mc, tf, fill hoặc order.');
    expect(row2).toHaveTextContent('Ghi timer là số giây từ 5 đến 300, hoặc để trống.');
    expect(screen.getByTestId('import-error-5')).toHaveTextContent('Đặt câu dự phòng ngay dưới một câu hỏi chính.');
  });

  it('JSON format sends format json and omits an empty title', async () => {
    const user = userEvent.setup();
    const { calls } = show({ 'POST /api/quizzes/import': () => ({ id: 'q6' }) });
    await user.click(await screen.findByTestId('import-format-json'));
    expect(screen.getByTestId('import-format-json')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('import-format-csv')).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByTestId('import-text'));
    await user.paste(JSON_TEXT);
    await user.click(screen.getByTestId('import-submit'));
    expect(await screen.findByText('editor q6')).toBeInTheDocument();
    expect(calls.find((c) => c.key === 'POST /api/quizzes/import')?.body).toEqual({ format: 'json', text: JSON_TEXT });
  });

  it('choosing a .json file fills the text and selects JSON', async () => {
    const user = userEvent.setup();
    show({});
    const file = new File([JSON_TEXT], 'unit-3.json', { type: 'application/json' });
    await user.upload(await screen.findByTestId('import-file'), file);
    expect(await screen.findByDisplayValue(JSON_TEXT)).toHaveAttribute('data-testid', 'import-text');
    expect(screen.getByTestId('import-format-json')).toHaveAttribute('aria-pressed', 'true');
  });

  it('an unreadable file shows a message, and the picker resets so the same file can be picked again (B7)', async () => {
    const user = userEvent.setup();
    show({});
    const bad = new File(['x'], 'quiz.csv', { type: 'text/csv' });
    bad.text = () => Promise.reject(new Error('NotReadableError'));
    const input = (await screen.findByTestId('import-file')) as HTMLInputElement;
    await user.upload(input, bad);
    expect(await screen.findByText('Không đọc được tệp này. Chọn tệp khác, hoặc dán nội dung vào ô bên dưới.')).toBeInTheDocument();
    expect(input.value).toBe('');

    await user.upload(input, new File(['type\tprompt'], 'quiz.csv', { type: 'text/csv' }));
    expect(await screen.findByDisplayValue('type\tprompt')).toBeInTheDocument();
    expect(screen.queryByText('Không đọc được tệp này. Chọn tệp khác, hoặc dán nội dung vào ô bên dưới.')).toBeNull();
    expect(input.value).toBe('');
  });
});
