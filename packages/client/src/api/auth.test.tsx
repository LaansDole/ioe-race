import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { jsonError, mockFetch } from '../test/mockFetch';
import { renderApp } from '../test/render';
import { RequireAuth, useAuth } from './auth';
import { api } from './client';

function Probe() {
  const auth = useAuth();
  return (
    <div>
      <p data-testid="status">{auth.status}</p>
      <p data-testid="name">{auth.name ?? ''}</p>
      <button onClick={() => void auth.login('secret12')}>login</button>
      <button onClick={() => void api.get('/api/quizzes').catch(() => undefined)}>load</button>
    </div>
  );
}

const anon = { setupRequired: false, authenticated: false, name: null };

describe('auth', () => {
  it('reports setup when no teacher exists yet', async () => {
    mockFetch({ 'GET /api/auth/me': () => ({ setupRequired: true, authenticated: false, name: null }) });
    renderApp(<Probe />);
    expect(await screen.findByText('setup')).toBeInTheDocument();
  });

  it('login moves to authed with the teacher name', async () => {
    const { calls } = mockFetch({
      'GET /api/auth/me': () => anon,
      'POST /api/auth/login': () => ({ name: 'Cô Lan' }),
    });
    renderApp(<Probe />);
    await screen.findByText('anon');
    await userEvent.setup().click(screen.getByRole('button', { name: 'login' }));
    expect(await screen.findByText('authed')).toBeInTheDocument();
    expect(screen.getByTestId('name')).toHaveTextContent('Cô Lan');
    expect(calls.find((c) => c.key === 'POST /api/auth/login')?.body).toEqual({ password: 'secret12' });
  });

  it('RequireAuth sends an anonymous teacher to /teacher/login', async () => {
    mockFetch({ 'GET /api/auth/me': () => anon });
    renderApp(
      <Routes>
        <Route path="/teacher/login" element={<p>login page</p>} />
        <Route
          path="/teacher"
          element={
            <RequireAuth>
              <p>secret</p>
            </RequireAuth>
          }
        />
      </Routes>,
      { route: '/teacher' },
    );
    expect(await screen.findByText('login page')).toBeInTheDocument();
    expect(screen.queryByText('secret')).toBeNull();
  });

  it('a 401 from any API call signs the teacher out', async () => {
    mockFetch({
      'GET /api/auth/me': () => ({ setupRequired: false, authenticated: true, name: 'Cô Lan' }),
      'GET /api/quizzes': () => jsonError(401, 'unauthenticated'),
    });
    renderApp(<Probe />);
    await screen.findByText('authed');
    await userEvent.setup().click(screen.getByRole('button', { name: 'load' }));
    expect(await screen.findByText('anon')).toBeInTheDocument();
  });
});
