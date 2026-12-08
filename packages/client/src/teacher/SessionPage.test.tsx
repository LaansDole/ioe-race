import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { RequireAuth } from '../api/auth';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorText } from '../i18n';
import { lastSocket, resetSockets } from '../test/fakeSocket';
import { mockFetch } from '../test/mockFetch';
import { progress, publicPlayer, resultRow, sessionInfo } from '../test/raceFixtures';
import { renderApp } from '../test/render';
import { SessionPage } from './SessionPage';

vi.mock('../race/socket', async (importOriginal) => {
  const { fakeConnect } = await import('../test/fakeSocket');
  return { ...(await importOriginal<typeof import('../race/socket')>()), connectSocket: fakeConnect };
});

const authed = { 'GET /api/auth/me': () => ({ setupRequired: false, authenticated: true, name: 'Cô Lan' }) };

function renderSession() {
  const user = userEvent.setup();
  renderApp(
    <Routes>
      <Route path="/teacher/session/:id" element={<SessionPage />} />
    </Routes>,
    { route: '/teacher/session/s1' },
  );
  return { user, s: lastSocket() };
}

beforeEach(() => {
  resetSockets();
  mockFetch(authed);
});

describe('SessionPage', () => {
  it('lobby shows PIN, join URL, projector link and count; start errors are shown', async () => {
    const { user, s } = renderSession();
    expect(s.auth).toEqual({ role: 'teacher', sessionId: 's1' });
    s.serverEmit('snapshot', { session: sessionInfo(), players: [progress(0), progress(6, { nickname: 'Minh' })] });
    expect(screen.getByTestId('host-status')).toHaveAttribute('data-status', 'lobby');
    expect(screen.getByTestId('host-pin')).toHaveTextContent('123456');
    expect(screen.getByTestId('host-join-url')).toHaveTextContent('http://192.168.1.5:3000/play?pin=123456');
    expect(screen.getByTestId('host-open-screen')).toHaveAttribute('href', '/screen/s1');
    expect(screen.getByTestId('host-open-screen')).toHaveAttribute('target', '_blank');
    expect(screen.getByTestId('host-player-count')).toHaveTextContent('2');
    await user.click(screen.getByTestId('host-start'));
    expect(s.sent('host:start')[0].payload).toEqual({});
    await s.reply('host:start', { ok: false, error: 'not_in_lobby' });
    expect(screen.getByRole('alert')).toHaveTextContent(errorText('not_in_lobby'));
  });

  it('disables start until a player has joined', () => {
    const { s } = renderSession();
    s.serverEmit('snapshot', { session: sessionInfo(), players: [] });
    expect(screen.getByTestId('host-start')).toBeDisabled();
    s.serverEmit('lobby', { players: [publicPlayer(0)] });
    expect(screen.getByTestId('host-start')).toBeEnabled();
  });

  it('pauses and resumes, and the clock freezes while paused', async () => {
    const { user, s } = renderSession();
    s.serverEmit('snapshot', { session: sessionInfo({ status: 'running', raceElapsedMs: 30_000 }), players: [progress(0)] });
    await user.click(screen.getByTestId('host-pause'));
    expect(s.sent('host:pause')).toHaveLength(1);
    await s.reply('host:pause', { ok: true });
    s.serverEmit('state', { status: 'paused', raceElapsedMs: 31_000 });
    expect(screen.getByTestId('host-status')).toHaveAttribute('data-status', 'paused');
    expect(screen.getByTestId('host-clock')).toHaveTextContent('09:29');
    expect(screen.queryByTestId('host-pause')).toBeNull();
    await user.click(screen.getByTestId('host-resume'));
    expect(s.sent('host:resume')).toHaveLength(1);
    await s.reply('host:resume', { ok: true });
  });

  it('ends the race only after confirming', async () => {
    const { user, s } = renderSession();
    s.serverEmit('snapshot', { session: sessionInfo({ status: 'running' }), players: [progress(0)] });
    await user.click(screen.getByTestId('host-end'));
    await user.click(screen.getByTestId('confirm-cancel'));
    expect(s.sent('host:end')).toHaveLength(0);
    await user.click(screen.getByTestId('host-end'));
    await user.click(screen.getByTestId('confirm-ok'));
    expect(s.sent('host:end')).toHaveLength(1);
    await s.reply('host:end', { ok: true });
  });

  it('shows each car with barrier and connection, and kicks after confirming', async () => {
    const { user, s } = renderSession();
    s.serverEmit('snapshot', {
      session: sessionInfo({ status: 'running' }),
      players: [progress(0), progress(6, { nickname: 'Minh', barrier: 3 })],
    });
    const row = screen.getByTestId('host-player-07');
    expect(row).toHaveAttribute('data-barrier', '3');
    expect(row).toHaveAttribute('data-connected', 'true');
    s.serverEmit('progress', progress(6, { nickname: 'Minh', barrier: 3, connected: false }));
    expect(screen.getByTestId('host-player-07')).toHaveAttribute('data-connected', 'false');
    await user.click(screen.getByTestId('host-kick-07'));
    await user.click(screen.getByTestId('confirm-ok'));
    expect(s.sent('host:kick')[0].payload).toEqual({ playerId: 'p7' });
    await s.reply('host:kick', { ok: true });
  });

  it('shows the results table with times, the CSV link and the way back', async () => {
    mockFetch({
      ...authed,
      'GET /api/sessions/s1/results': () => [
        resultRow(1, 4, { nickname: 'Lan', totalTimeMs: 95_400 }),
        resultRow(2, 0, { barrier: 7, finishMs: null, totalTimeMs: null }),
      ],
    });
    const { s } = renderSession();
    s.serverEmit('snapshot', { session: sessionInfo({ status: 'ended' }), players: [] });
    const first = await screen.findByTestId('results-row-1');
    expect(screen.getByTestId('results-table')).toBeInTheDocument();
    expect(first).toHaveTextContent('05');
    expect(first).toHaveTextContent('Lan');
    expect(first).toHaveTextContent('01:35.4');
    expect(screen.getByTestId('results-row-2')).toHaveTextContent('—');
    expect(screen.getByTestId('results-csv')).toHaveAttribute('href', '/api/sessions/s1/results.csv');
    expect(screen.getByTestId('results-back')).toHaveAttribute('href', '/teacher');
  });

  it('a socket the server no longer recognises sends the teacher to the login page, with the way back (B8)', async () => {
    function LoginProbe() {
      return <p>{`login from ${(useLocation().state as { from?: string } | null)?.from}`}</p>;
    }
    renderApp(
      <Routes>
        <Route path="/teacher/login" element={<LoginProbe />} />
        <Route
          path="/teacher/session/:id"
          element={
            <RequireAuth>
              <SessionPage />
            </RequireAuth>
          }
        />
      </Routes>,
      { route: '/teacher/session/s1' },
    );
    await screen.findByText('Đang kết nối...');
    lastSocket().serverEmit('connect_error', new Error('unauthenticated'));
    expect(await screen.findByText('login from /teacher/session/s1')).toBeInTheDocument();
  });

  it('a host action answered with unauthenticated also goes to the login page (B8)', async () => {
    function LoginProbe() {
      return <p>login page</p>;
    }
    renderApp(
      <Routes>
        <Route path="/teacher/login" element={<LoginProbe />} />
        <Route
          path="/teacher/session/:id"
          element={
            <RequireAuth>
              <SessionPage />
            </RequireAuth>
          }
        />
      </Routes>,
      { route: '/teacher/session/s1' },
    );
    const user = userEvent.setup();
    await screen.findByText('Đang kết nối...');
    const s = lastSocket();
    s.serverEmit('snapshot', { session: sessionInfo(), players: [progress(0)] });
    await user.click(screen.getByTestId('host-start'));
    await s.reply('host:start', { ok: false, error: 'unauthenticated' });
    expect(await screen.findByText('login page')).toBeInTheDocument();
  });
});
