import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { errorText } from '../i18n';
import { lastSocket, resetSockets } from '../test/fakeSocket';
import { mockFetch } from '../test/mockFetch';
import { mcQuestion, progress, publicPlayer, questionMsg, resultRow, sessionInfo } from '../test/raceFixtures';
import { renderApp } from '../test/render';
import { PlayPage } from './PlayPage';

vi.mock('../race/socket', async (importOriginal) => {
  const { fakeConnect } = await import('../test/fakeSocket');
  return { ...(await importOriginal<typeof import('../race/socket')>()), connectSocket: fakeConnect };
});

const me = publicPlayer(6, 'Minh');

function renderPlay(route = '/play') {
  return renderApp(
    <Routes>
      <Route path="/play" element={<PlayPage />} />
    </Routes>,
    { route },
  );
}

async function joinAs(route = '/play?pin=123456') {
  const user = userEvent.setup();
  renderPlay(route);
  const s = lastSocket();
  s.serverConnect();
  await user.type(screen.getByTestId('join-nickname'), 'Minh');
  await user.click(screen.getByTestId('join-submit'));
  await s.reply('join', { ok: true, playerToken: 'tok', player: me, session: sessionInfo() });
  return { user, s };
}

beforeEach(() => {
  resetSockets();
  mockFetch({ 'GET /api/auth/me': () => ({ setupRequired: false, authenticated: false, name: null }) });
});

describe('PlayPage', () => {
  it('prefills the PIN from ?pin=, joins and waits with the own plate', async () => {
    const { s } = await joinAs();
    expect(s.auth).toEqual({ role: 'player' });
    expect(s.sent('join')[0].payload).toEqual({ pin: '123456', nickname: 'Minh' });
    expect(screen.getByTestId('play-waiting')).toBeInTheDocument();
    expect(screen.getByTestId('play-plate')).toHaveTextContent('07');
    expect(screen.getByTestId('play-plate')).toHaveTextContent('Minh');
    expect(JSON.parse(localStorage.getItem('vedich.player')!)).toEqual({ pin: '123456', playerToken: 'tok', nickname: 'Minh' });
  });

  it('accepts digits only in the PIN and shows the translated error for a refused join', async () => {
    const user = userEvent.setup();
    renderPlay('/play');
    const s = lastSocket();
    s.serverConnect();
    await user.type(screen.getByTestId('join-pin'), '12a3456');
    expect(screen.getByTestId('join-pin')).toHaveValue('123456');
    await user.type(screen.getByTestId('join-nickname'), 'Minh');
    await user.click(screen.getByTestId('join-submit'));
    await s.reply('join', { ok: false, error: 'nickname_taken' });
    expect(screen.getByTestId('join-error')).toHaveTextContent(errorText('nickname_taken'));
    expect(localStorage.getItem('vedich.player')).toBeNull();
  });

  it('resumes from the stored token on connect and shows the re-sent question', async () => {
    localStorage.setItem('vedich.player', JSON.stringify({ pin: '123456', playerToken: 'tok' }));
    renderPlay();
    const s = lastSocket();
    s.serverConnect();
    expect(s.sent('resume')[0].payload).toEqual({ playerToken: 'tok' });
    await s.reply('resume', {
      ok: true,
      player: progress(6, { nickname: 'Minh', barrier: 3 }),
      session: sessionInfo({ status: 'running', raceElapsedMs: 60_000 }),
    });
    s.serverEmit('question', questionMsg(mcQuestion('q4'), { barrierIndex: 3, raceElapsedMs: 60_000 }));
    expect(screen.getByTestId('play-question')).toHaveAttribute('data-question-id', 'q4');
    expect(screen.getByTestId('play-minitrack')).toHaveAttribute('data-barrier', '3');
  });

  it('forgets a stale token and shows the join screen without an error', async () => {
    localStorage.setItem('vedich.player', JSON.stringify({ pin: '654321', playerToken: 'old' }));
    renderPlay('/play');
    const s = lastSocket();
    s.serverConnect();
    await s.reply('resume', { ok: false, error: 'bad_token' });
    expect(localStorage.getItem('vedich.player')).toBeNull();
    expect(screen.getByTestId('join-pin')).toHaveValue('654321');
    expect(screen.queryByTestId('join-error')).toBeNull();
  });

  it('shows countdown digits, holds through state running and cuts to the question', async () => {
    const { s } = await joinAs();
    s.serverEmit('countdown', { ms: 3000 });
    expect(screen.getByTestId('play-countdown')).toHaveTextContent('3');
    s.serverEmit('state', { status: 'running', raceElapsedMs: 0 });
    expect(screen.getByTestId('play-countdown')).toBeInTheDocument();
    s.serverEmit('question', questionMsg());
    expect(screen.queryByTestId('play-countdown')).toBeNull();
    expect(screen.getByTestId('play-question')).toBeInTheDocument();
  });

  it('sends the selected answer with the question id and shows the penalty feedback on the backup', async () => {
    const { user, s } = await joinAs();
    s.serverEmit('state', { status: 'running', raceElapsedMs: 0 });
    s.serverEmit('question', questionMsg());
    await user.click(screen.getByTestId('mc-option-0'));
    await user.click(screen.getByTestId('play-submit'));
    expect(s.sent('answer')[0].payload).toEqual({ questionId: 'q1', answer: { type: 'mc', optionId: 'oa' } });
    // The server sends result and the next question before the ack.
    s.serverEmit('result', { correct: false, timedOut: false, barrier: 0, gained: 0, points: 0, penalties: 1, penaltyS: 5 });
    s.serverEmit('question', questionMsg(mcQuestion('q1b')));
    await s.reply('answer', { ok: true });
    expect(screen.getByTestId('play-question')).toHaveAttribute('data-question-id', 'q1b');
    expect(screen.getByTestId('play-feedback')).toHaveTextContent('Sai. +5 giây. Câu dự phòng.');
    expect(screen.getByTestId('play-penalty-tag')).toHaveTextContent('+5s');
    expect(screen.getByTestId('play-submit')).toBeDisabled();
  });

  it('shows the paused overlay and the offline banner, and resumes again after reconnecting', async () => {
    const { s } = await joinAs();
    s.serverEmit('state', { status: 'running', raceElapsedMs: 0 });
    s.serverEmit('question', questionMsg());
    s.serverEmit('state', { status: 'paused', raceElapsedMs: 4000 });
    expect(screen.getByTestId('play-paused')).toBeInTheDocument();
    s.serverDisconnect();
    expect(screen.getByTestId('play-offline')).toBeInTheDocument();
    s.serverConnect();
    expect(screen.queryByTestId('play-offline')).toBeNull();
    expect(s.sent('resume')).toHaveLength(1);
    expect(s.sent('resume')[0].payload).toEqual({ playerToken: 'tok' });
  });

  it('shows the finish rank and time, then the final rank, and forgets the token', async () => {
    const { s } = await joinAs();
    s.serverEmit('finished', { rank: 2, finishMs: 90_400, totalTimeMs: 95_400, points: 990 });
    expect(screen.getByTestId('play-finished')).toBeInTheDocument();
    expect(screen.getByTestId('play-finished-rank')).toHaveTextContent('2');
    expect(screen.getByTestId('play-finished-time')).toHaveTextContent('01:35.4');
    s.serverEmit('raceEnd', {
      results: [resultRow(1, 0), resultRow(2, 1), resultRow(3, 2), resultRow(5, 6, { nickname: 'Minh' })],
    });
    expect(screen.getByTestId('play-final')).toBeInTheDocument();
    expect(screen.getByTestId('play-final-rank')).toHaveTextContent('5');
    expect(localStorage.getItem('vedich.player')).toBeNull();
  });

  it('shows the kicked screen and forgets the token', async () => {
    const { s } = await joinAs();
    s.serverEmit('kicked');
    s.serverDisconnect('io server disconnect');
    expect(screen.getByTestId('play-kicked')).toBeInTheDocument();
    expect(screen.queryByTestId('play-offline')).toBeNull();
    expect(localStorage.getItem('vedich.player')).toBeNull();
  });

  it('redirects / to the join screen', async () => {
    renderApp(<AppRoutes />, { route: '/' });
    expect(await screen.findByTestId('join-pin')).toBeInTheDocument();
  });

  it('a fresh page load with a stored player asks before resuming; continue resumes, and later reconnects do not ask (B19)', async () => {
    const user = userEvent.setup();
    localStorage.setItem('vedich.player', JSON.stringify({ pin: '123456', playerToken: 'tok', nickname: 'Minh' }));
    renderPlay();
    const s = lastSocket();
    s.serverConnect();
    expect(s.sent('resume')).toHaveLength(0);
    expect(screen.getByTestId('play-resume')).toHaveTextContent('Minh');
    expect(screen.queryByTestId('join-pin')).toBeNull();
    await user.click(screen.getByTestId('play-resume-continue'));
    expect(s.sent('resume')[0].payload).toEqual({ playerToken: 'tok' });
    await s.reply('resume', { ok: true, player: progress(6, { nickname: 'Minh' }), session: sessionInfo() });
    expect(screen.getByTestId('play-waiting')).toBeInTheDocument();
    s.serverDisconnect();
    s.serverConnect();
    expect(s.sent('resume')).toHaveLength(2);
    expect(screen.queryByTestId('play-resume')).toBeNull();
  });

  it('"join as someone else" forgets the stored player and shows the join form (B19)', async () => {
    const user = userEvent.setup();
    localStorage.setItem('vedich.player', JSON.stringify({ pin: '123456', playerToken: 'tok', nickname: 'Minh' }));
    renderPlay();
    const s = lastSocket();
    s.serverConnect();
    await user.click(screen.getByTestId('play-resume-new'));
    expect(localStorage.getItem('vedich.player')).toBeNull();
    expect(s.sent('resume')).toHaveLength(0);
    expect(screen.getByTestId('join-pin')).toHaveValue('123456');
    s.serverDisconnect();
    s.serverConnect();
    expect(s.sent('resume')).toHaveLength(0);
  });
});
