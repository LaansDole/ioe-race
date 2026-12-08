import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { lastSocket, resetSockets } from '../test/fakeSocket';
import { mockFetch } from '../test/mockFetch';
import { progress, publicPlayer, resultRow, sessionInfo } from '../test/raceFixtures';
import { renderApp } from '../test/render';
import { ScreenPage } from './ScreenPage';

vi.mock('../race/socket', async (importOriginal) => {
  const { fakeConnect } = await import('../test/fakeSocket');
  return { ...(await importOriginal<typeof import('../race/socket')>()), connectSocket: fakeConnect };
});

function renderScreen() {
  renderApp(
    <Routes>
      <Route path="/screen/:sessionId" element={<ScreenPage />} />
    </Routes>,
    { route: '/screen/s1' },
  );
  return lastSocket();
}

beforeEach(() => {
  resetSockets();
  mockFetch({ 'GET /api/auth/me': () => ({ setupRequired: false, authenticated: false, name: null }) });
});
afterEach(() => vi.useRealTimers());

describe('ScreenPage', () => {
  it('lobby shows PIN, local QR, join URL, player count and parked cars', () => {
    const s = renderScreen();
    expect(s.auth).toEqual({ role: 'screen', sessionId: 's1' });
    s.serverEmit('snapshot', { session: sessionInfo(), players: [progress(0), progress(6, { nickname: 'Minh' })] });
    expect(screen.getByTestId('screen-lobby')).toBeInTheDocument();
    expect(screen.getByTestId('screen-pin')).toHaveTextContent('123456');
    expect(screen.getByTestId('screen-qr').querySelector('path')?.getAttribute('d')).toMatch(/^M0 0h1v1h-1z/);
    expect(screen.getByTestId('screen-join-url')).toHaveTextContent('http://192.168.1.5:3000/play?pin=123456');
    expect(screen.getByTestId('screen-player-count')).toHaveTextContent('2');
    expect(screen.getByTestId('screen-lobby-car-07')).toHaveTextContent('Minh');
    s.serverEmit('lobby', { players: [publicPlayer(0), publicPlayer(6, 'Minh'), publicPlayer(7)] });
    expect(screen.getByTestId('screen-player-count')).toHaveTextContent('3');
    expect(screen.getByTestId('screen-lobby-car-08')).toBeInTheDocument();
  });

  it('counts down 3, 2, 1, holds ĐUA! for 600 ms, then shows the race', () => {
    vi.useFakeTimers();
    const s = renderScreen();
    s.serverEmit('snapshot', { session: sessionInfo(), players: [progress(0)] });
    s.serverEmit('countdown', { ms: 3000 });
    expect(screen.getByTestId('screen-countdown')).toHaveTextContent('3');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('screen-countdown')).toHaveTextContent('2');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('screen-countdown')).toHaveTextContent('1');
    s.serverEmit('state', { status: 'running', raceElapsedMs: 0 });
    expect(screen.getByTestId('screen-countdown')).toHaveTextContent('Đua!');
    act(() => {
      vi.advanceTimersByTime(750);
    });
    expect(screen.queryByTestId('screen-countdown')).toBeNull();
    expect(screen.getByTestId('screen-race')).toBeInTheDocument();
  });

  it('places cars at their barrier and ranks only the top 5 in the sidebar', () => {
    const s = renderScreen();
    const players = [0, 1, 2, 3, 4, 5, 6].map((i) => progress(i, { barrier: i, reachedAtMs: 1000 * i }));
    s.serverEmit('snapshot', { session: sessionInfo({ status: 'running', raceElapsedMs: 10_000 }), players });
    expect(screen.getByTestId('screen-track')).toBeInTheDocument();
    const car = screen.getByTestId('screen-car-07');
    expect(car).toHaveAttribute('data-barrier', '6');
    expect(car.style.getPropertyValue('--x')).toBe('6');
    expect(['1', '2', '3', '4', '5'].map((r) => screen.getByTestId(`screen-top-${r}`).getAttribute('data-number'))).toEqual([
      '07',
      '06',
      '05',
      '04',
      '03',
    ]);
    expect(screen.queryByTestId('screen-top-6')).toBeNull();
    s.serverEmit('progress', progress(0, { barrier: 9, reachedAtMs: 9000 }));
    expect(screen.getByTestId('screen-car-01')).toHaveAttribute('data-barrier', '9');
    expect(screen.getByTestId('screen-top-1')).toHaveAttribute('data-number', '01');
    expect(screen.getByTestId('screen-finished-count')).toHaveTextContent('0/7');
  });

  it('shows the paused overlay and freezes the race clock', () => {
    vi.useFakeTimers();
    const s = renderScreen();
    s.serverEmit('snapshot', { session: sessionInfo({ status: 'paused', raceElapsedMs: 60_000 }), players: [progress(0)] });
    expect(screen.getByTestId('screen-paused')).toBeInTheDocument();
    expect(screen.getByTestId('screen-clock')).toHaveTextContent('09:00');
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('screen-clock')).toHaveTextContent('09:00');
    s.serverEmit('state', { status: 'running', raceElapsedMs: 60_000 });
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByTestId('screen-clock')).toHaveTextContent('08:58');
    expect(screen.queryByTestId('screen-paused')).toBeNull();
  });

  it('shows the podium for the top 3 from raceEnd', () => {
    const s = renderScreen();
    s.serverEmit('snapshot', {
      session: sessionInfo({ status: 'running' }),
      players: [progress(0), progress(1), progress(2), progress(3)],
    });
    s.serverEmit('raceEnd', { results: [resultRow(1, 2), resultRow(2, 0), resultRow(3, 3), resultRow(4, 1)] });
    expect(screen.getByTestId('screen-podium')).toBeInTheDocument();
    expect(['1', '2', '3'].map((r) => screen.getByTestId(`screen-podium-${r}`).getAttribute('data-number'))).toEqual([
      '03',
      '01',
      '04',
    ]);
    expect(screen.queryByTestId('screen-podium-4')).toBeNull();
  });

  it('keeps sound off by default and persists the toggle', async () => {
    const user = userEvent.setup();
    renderScreen();
    const toggle = screen.getByTestId('screen-sound-toggle');
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(localStorage.getItem('vedich.sound')).toBe('on');
  });

  it('shows a reconnecting band and holds the clock while the socket is down (B12)', () => {
    vi.useFakeTimers();
    const s = renderScreen();
    s.serverConnect();
    s.serverEmit('snapshot', { session: sessionInfo({ status: 'running', raceElapsedMs: 60_000 }), players: [progress(0)] });
    expect(screen.queryByTestId('screen-offline')).toBeNull();
    s.serverDisconnect();
    expect(screen.getByTestId('screen-offline')).toHaveTextContent('Mất kết nối với máy giáo viên. Đang kết nối lại.');
    expect(screen.getByTestId('screen-race')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByTestId('screen-clock')).toHaveTextContent('09:00');
    s.serverConnect();
    s.serverEmit('snapshot', { session: sessionInfo({ status: 'running', raceElapsedMs: 70_000 }), players: [progress(0)] });
    expect(screen.queryByTestId('screen-offline')).toBeNull();
    expect(screen.getByTestId('screen-clock')).toHaveTextContent('08:50');
  });

  it('opened mid-countdown it shows the digit for the time left, then the race (B13)', () => {
    vi.useFakeTimers();
    const s = renderScreen();
    s.serverEmit('snapshot', {
      session: sessionInfo({ status: 'countdown' }),
      players: [progress(0)],
      countdown: { ms: 3000, remainingMs: 1500 },
    });
    expect(screen.getByTestId('screen-countdown')).toHaveTextContent('2');
    act(() => {
      vi.advanceTimersByTime(750);
    });
    expect(screen.getByTestId('screen-countdown')).toHaveTextContent('1');
  });
});
