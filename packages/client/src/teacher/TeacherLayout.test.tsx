import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { RequireAuth } from '../api/auth';
import { mockFetch } from '../test/mockFetch';
import { renderApp } from '../test/render';
import { TeacherLayout } from './TeacherLayout';

const tree = (
  <Routes>
    <Route path="/teacher/login" element={<p>login page</p>} />
    <Route
      path="/teacher"
      element={
        <RequireAuth>
          <TeacherLayout />
        </RequireAuth>
      }
    >
      <Route index element={<p>list</p>} />
    </Route>
  </Routes>
);

const authed = { setupRequired: false, authenticated: true, name: 'Cô Lan' };

describe('TeacherLayout', () => {
  it('switching to English relabels the nav and persists the choice', async () => {
    const user = userEvent.setup();
    mockFetch({ 'GET /api/auth/me': () => authed });
    renderApp(tree, { route: '/teacher' });
    expect(await screen.findByTestId('nav-quizzes')).toHaveTextContent('Bộ câu hỏi');
    expect(screen.getByText('list')).toBeInTheDocument();
    expect(screen.getByTestId('lang-vi')).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByTestId('lang-en'));
    expect(await screen.findByText('Quizzes')).toBeInTheDocument();
    expect(screen.getByTestId('nav-logout')).toHaveTextContent('Sign out');
    expect(screen.getByTestId('lang-en')).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('vedich.lang')).toBe('en');
  });

  it('logout returns to the login page', async () => {
    const user = userEvent.setup();
    const { calls } = mockFetch({
      'GET /api/auth/me': () => authed,
      'POST /api/auth/logout': () => ({}),
    });
    renderApp(tree, { route: '/teacher' });
    await user.click(await screen.findByTestId('nav-logout'));
    expect(await screen.findByText('login page')).toBeInTheDocument();
    expect(calls.map((c) => c.key)).toContain('POST /api/auth/logout');
  });
});
