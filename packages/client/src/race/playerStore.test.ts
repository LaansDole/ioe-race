import { describe, expect, it } from 'vitest';
import type { ResultMsg } from '@ioe-race/shared';
import { mcQuestion, progress, publicPlayer, questionMsg, resultRow, sessionInfo } from '../test/raceFixtures';
import {
  FEEDBACK_MS,
  GATE_HOLD_MS,
  feedbackVisible,
  forgetsToken,
  gateOpen,
  initialPlayerState,
  ownResult,
  playerReducer,
  questionRemainingMs,
  type PlayerAction,
  type PlayerState,
} from './playerStore';
import { elapsedAt } from './useClock';

const me = publicPlayer(6, 'Minh');
const joined: PlayerAction = { type: 'joined', ack: { playerToken: 'tok', player: me, session: sessionInfo() }, at: 0 };
const run = (...actions: PlayerAction[]): PlayerState => actions.reduce(playerReducer, initialPlayerState);
const wrong: ResultMsg = { correct: false, timedOut: false, barrier: 0, gained: 0, points: 0, penalties: 1, penaltyS: 5 };
const right: ResultMsg = { correct: true, timedOut: false, barrier: 1, gained: 100, points: 100, penalties: 0, penaltyS: 0 };

describe('playerReducer', () => {
  it('starts on the join screen', () => {
    expect(initialPlayerState.phase).toBe('join');
  });

  it('moves to waiting with the player and session after a join ack', () => {
    const s = run(joined);
    expect(s.phase).toBe('waiting');
    expect(s.player).toEqual(me);
    expect(s.session?.pin).toBe('123456');
    expect(s.error).toBeNull();
  });

  it('stays on the join screen with the error code after a refused join', () => {
    const s = run({ type: 'joinFailed', error: 'nickname_taken' });
    expect(s.phase).toBe('join');
    expect(s.error).toBe('nickname_taken');
  });

  it('holds the countdown through state running and cuts to the question when it arrives', () => {
    const counting = run(joined, { type: 'countdown', msg: { ms: 3000 }, at: 1000 });
    expect(counting.phase).toBe('countdown');
    expect(counting.countdown).toEqual({ ms: 3000, at: 1000 });
    const started = playerReducer(counting, { type: 'state', msg: { status: 'running', raceElapsedMs: 0 }, at: 4000 });
    expect(started.phase).toBe('countdown');
    const asked = playerReducer(started, { type: 'question', msg: questionMsg(), at: 4010 });
    expect(asked.phase).toBe('question');
    expect(asked.question?.question.id).toBe('q1');
    expect(asked.deadlineMs).toBe(30_000);
    expect(asked.barrier).toBe(0);
  });

  it('keeps the barrier after a wrong answer, counts the penalty and shows feedback for 2 s', () => {
    const s = run(joined, { type: 'question', msg: questionMsg(), at: 0 }, { type: 'result', msg: wrong, at: 5000 });
    expect(s.barrier).toBe(0);
    expect(s.penalties).toBe(1);
    expect(s.feedback).toEqual({ correct: false, timedOut: false, gained: 0, penaltyS: 5, at: 5000 });
    expect(feedbackVisible(s.feedback, 5000 + FEEDBACK_MS - 1)).toBe(true);
    expect(feedbackVisible(s.feedback, 5000 + FEEDBACK_MS)).toBe(false);
    expect(gateOpen(s.feedback, 5001)).toBe(false);
  });

  it('advances after a correct answer and opens the gate for 900 ms', () => {
    const s = run(joined, { type: 'question', msg: questionMsg(), at: 0 }, { type: 'result', msg: right, at: 8000 });
    expect(s.barrier).toBe(1);
    expect(s.points).toBe(100);
    expect(gateOpen(s.feedback, 8000 + GATE_HOLD_MS - 1)).toBe(true);
    expect(gateOpen(s.feedback, 8000 + GATE_HOLD_MS)).toBe(false);
  });

  it('freezes the race clock and the question timer while paused', () => {
    const asked = run(
      joined,
      { type: 'state', msg: { status: 'running', raceElapsedMs: 0 }, at: 90_000 },
      { type: 'question', msg: questionMsg(mcQuestion(), { raceElapsedMs: 10_000, remainingMs: 30_000 }), at: 100_000 },
    );
    expect(asked.deadlineMs).toBe(40_000);
    const paused = playerReducer(asked, { type: 'state', msg: { status: 'paused', raceElapsedMs: 12_000 }, at: 102_000 });
    expect(paused.paused).toBe(true);
    expect(elapsedAt(paused.clock!, 200_000)).toBe(12_000);
    expect(questionRemainingMs(paused, elapsedAt(paused.clock!, 200_000))).toBe(28_000);
    const resumed = playerReducer(paused, { type: 'state', msg: { status: 'running', raceElapsedMs: 12_000 }, at: 300_000 });
    expect(resumed.paused).toBe(false);
    expect(elapsedAt(resumed.clock!, 301_000)).toBe(13_000);
  });

  it('goes from finished to the final result and finds the own row', () => {
    const fin = run(
      joined,
      { type: 'question', msg: questionMsg(), at: 0 },
      { type: 'finished', msg: { rank: 2, finishMs: 90_000, totalTimeMs: 95_000, points: 990 } },
    );
    expect(fin.phase).toBe('finished');
    expect(fin.finished?.rank).toBe(2);
    expect(fin.barrier).toBe(10);
    expect(fin.question).toBeNull();
    const results = [resultRow(1, 0), resultRow(2, 1), resultRow(3, 2), resultRow(5, 6)];
    const end = playerReducer(fin, { type: 'raceEnd', msg: { results } });
    expect(end.phase).toBe('final');
    expect(ownResult(end)?.rank).toBe(5);
  });

  it('clears everything when kicked', () => {
    const s = run(joined, { type: 'question', msg: questionMsg(), at: 0 }, { type: 'kicked' });
    expect(s.phase).toBe('kicked');
    expect(s.player).toBeNull();
    expect(s.question).toBeNull();
  });

  it('restores progress on resume and keeps the current question when the same player resumes again', () => {
    const ack = {
      player: progress(6, { nickname: 'Minh', barrier: 3, penalties: 2, points: 280 }),
      session: sessionInfo({ status: 'paused', raceElapsedMs: 50_000 }),
    };
    const fresh = run({ type: 'resumed', ack, at: 0 });
    expect(fresh.phase).toBe('waiting');
    expect(fresh.player).toEqual(me);
    expect([fresh.barrier, fresh.penalties, fresh.points]).toEqual([3, 2, 280]);
    expect(fresh.paused).toBe(true);
    const asked = playerReducer(fresh, { type: 'question', msg: questionMsg(mcQuestion('q9'), { barrierIndex: 3 }), at: 10 });
    const again = playerReducer(asked, { type: 'resumed', ack, at: 20 });
    expect(again.phase).toBe('question');
    expect(again.question?.question.id).toBe('q9');
  });

  it('keeps a question or finished that lands before the resume ack (polling transport)', () => {
    const ack = {
      player: progress(6, { nickname: 'Minh', barrier: 3, penalties: 2, points: 280 }),
      session: sessionInfo({ status: 'running', raceElapsedMs: 50_000 }),
    };
    const early = run(
      { type: 'question', msg: questionMsg(mcQuestion('q4'), { barrierIndex: 3, raceElapsedMs: 50_000, remainingMs: 12_000 }), at: 5 },
      { type: 'resumed', ack, at: 10 },
    );
    expect(early.phase).toBe('question');
    expect(early.player).toEqual(me);
    expect(early.question?.question.id).toBe('q4');
    expect(early.deadlineMs).toBe(62_000);

    const done = run(
      { type: 'finished', msg: { rank: 2, finishMs: 48_000, totalTimeMs: 58_000, points: 900 } },
      { type: 'resumed', ack, at: 10 },
    );
    expect(done.phase).toBe('finished');
    expect(done.finished?.rank).toBe(2);
    expect(done.player).toEqual(me);
  });

  it('keeps a question that lands before the join ack (late join on polling transport)', () => {
    const early = run(
      { type: 'question', msg: questionMsg(mcQuestion('q1'), { raceElapsedMs: 30_000 }), at: 5 },
      { type: 'joined', ack: { playerToken: 'tok', player: me, session: sessionInfo({ status: 'running', raceElapsedMs: 30_000 }) }, at: 10 },
    );
    expect(early.phase).toBe('question');
    expect(early.question?.question.id).toBe('q1');
  });

  it('keeps the option and chip arrangement already on screen when the same id is re-sent', () => {
    const first = run(joined, { type: 'question', msg: questionMsg(mcQuestion('q1')), at: 0 });
    const reshuffled = mcQuestion('q1', {
      options: [
        { id: 'oc', text: 'going' },
        { id: 'oa', text: 'go' },
        { id: 'ob', text: 'goes' },
      ],
    });
    const again = playerReducer(first, {
      type: 'question',
      msg: questionMsg(reshuffled, { raceElapsedMs: 30_000 }),
      at: 10,
    });
    expect(again.question?.question).toBe(first.question?.question);
    expect(again.deadlineMs).toBe(60_000);
    // A different id replaces the arrangement.
    const next = playerReducer(again, { type: 'question', msg: questionMsg(mcQuestion('q2'), { raceElapsedMs: 60_000 }), at: 20 });
    expect(next.question?.question.id).toBe('q2');
  });

  it('maps resume errors: kicked shows the kicked screen, ended returns to join with the error, bad_token returns silently', () => {
    expect(run({ type: 'resumeFailed', error: 'kicked' }).phase).toBe('kicked');
    const ended = run({ type: 'resumeFailed', error: 'ended' });
    expect([ended.phase, ended.error]).toEqual(['join', 'ended']);
    const stale = run({ type: 'resumeFailed', error: 'bad_token' });
    expect([stale.phase, stale.error]).toEqual(['join', null]);
  });

  it('flags offline without leaving the current phase', () => {
    const asked = run(joined, { type: 'question', msg: questionMsg(), at: 0 });
    const off = playerReducer(asked, { type: 'connection', online: false });
    expect([off.phase, off.offline]).toEqual(['question', true]);
    expect(playerReducer(off, { type: 'connection', online: true }).offline).toBe(false);
  });
});

describe('forgetsToken', () => {
  it('forgets the stored token only for bad_token, kicked and ended', () => {
    expect(['bad_token', 'kicked', 'ended', 'network', 'bad_pin'].map(forgetsToken)).toEqual([true, true, true, false, false]);
  });
});
