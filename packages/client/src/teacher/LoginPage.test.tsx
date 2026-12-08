import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { RequireAuth } from '../api/auth';
import { jsonError, mockFetch } from '../test/mockFetch';
import { renderApp } from '../test/render';
import { LoginPage } from './LoginPage';

const tree = (
  <Routes>
    <Route path="/teacher/login" element={<LoginPage />} />
    <Route
      path="/teacher"
      element={
        <RequireAuth>
          <p>quiz list</p>
        </RequireAuth>
      }
    />
    <Route
      path="/teacher/quiz/:id"
      element={
        <RequireAuth>
          <p>editor</p>
        </RequireAuth>
      }
    />
  </Routes>
);

const anon = { setupRequired: false, authenticated: false, name: null };

describe('LoginPage', () => {
  it('on first run creates the teacher account and opens the quiz list', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({
      'GET /api/auth/me': () => ({ setupRequired: true, authenticated: false, name: null }),
      'POST /api/auth/setup': (init) => ({ name: (init.body as { name: string }).name }),
    });
    renderApp(tree, { route: '/teacher/login' });
    await user.type(await screen.findByTestId('setup-name'), 'Cô Lan');
    await user.type(screen.getByTestId('setup-password'), 'secret12');
    await user.click(screen.getByTestId('setup-submit'));
    expect(await screen.findByText('quiz list')).toBeInTheDocument();
    expect(calls.find((c) => c.key === 'POST /api/auth/setup')?.body).toEqual({ name: 'Cô Lan', password: 'secret12' });
  });

  it('setup refuses a short password without calling the server', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({
      'GET /api/auth/me': () => ({ setupRequired: true, authenticated: false, name: null }),
    });
    renderApp(tree, { route: '/teacher/login' });
    await user.type(await screen.findByTestId('setup-name'), 'Cô Lan');
    await user.type(screen.getByTestId('setup-password'), '12345');
    await user.click(screen.getByTestId('setup-submit'));
    expect(screen.getByTestId('setup-password')).toHaveAccessibleDescription('Ít nhất 6 ký tự. Nhập ít nhất 6 ký tự.');
    expect(calls.map((c) => c.key)).toEqual(['GET /api/auth/me']);
  });

  it('a wrong password shows login-error', async () => {
    const user = userEvent.setup();
    mockFetch({
      'GET /api/auth/me': () => anon,
      'POST /api/auth/login': () => jsonError(401, 'bad_credentials'),
    });
    renderApp(tree, { route: '/teacher/login' });
    await user.type(await screen.findByTestId('login-password'), 'wrong-one');
    await user.click(screen.getByTestId('login-submit'));
    expect(await screen.findByTestId('login-error')).toHaveTextContent('Sai mật khẩu. Thử lại.');
  });

  it('after signing in returns to the page that required it', async () => {
    const user = userEvent.setup();
    mockFetch({
      'GET /api/auth/me': () => anon,
      'POST /api/auth/login': () => ({ name: 'Cô Lan' }),
    });
    renderApp(tree, { route: '/teacher/quiz/q1' });
    await user.type(await screen.findByTestId('login-password'), 'secret12');
    await user.click(screen.getByTestId('login-submit'));
    expect(await screen.findByText('editor')).toBeInTheDocument();
  });
});
