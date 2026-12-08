import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublicQuestion, ResultMsg } from '@ioe-race/shared';
import { initialPlayerState, playerReducer, type PlayerAction, type PlayerState } from '../race/playerStore';
import { mcQuestion, publicPlayer, questionMsg, sessionInfo } from '../test/raceFixtures';
import { clockNow } from '../race/useClock';
import { QuestionScreen } from './QuestionScreen';

function asked(question: PublicQuestion = mcQuestion(), ...more: PlayerAction[]): PlayerState {
  const now = clockNow();
  const actions: PlayerAction[] = [
    { type: 'joined', ack: { playerToken: 't', player: publicPlayer(6, 'Minh'), session: sessionInfo() }, at: now },
    { type: 'state', msg: { status: 'running', raceElapsedMs: 0 }, at: now },
    { type: 'question', msg: questionMsg(question), at: now },
    ...more,
  ];
  return actions.reduce(playerReducer, initialPlayerState);
}

const result = (msg: Partial<ResultMsg>): PlayerAction => ({
  type: 'result',
  msg: { correct: false, timedOut: false, barrier: 0, gained: 0, points: 0, penalties: 1, penaltyS: 5, ...msg },
  at: clockNow(),
});

afterEach(() => vi.useRealTimers());

describe('QuestionScreen', () => {
  it('renders the HUD, mini-track, timer and closed gate for the current question', () => {
    vi.useFakeTimers();
    render(<QuestionScreen state={asked()} onAnswer={vi.fn()} />);
    const card = screen.getByTestId('play-question');
    expect(card).toHaveAttribute('data-question-id', 'q1');
    expect(card).toHaveAttribute('data-type', 'mc');
    expect(screen.getByTestId('play-prompt')).toHaveTextContent('She to school every day.');
    expect(screen.getByTestId('play-plate')).toHaveTextContent('07');
    expect(screen.getByTestId('play-barrier-counter')).toHaveTextContent('0/10');
    expect(screen.getByTestId('play-race-clock')).toHaveTextContent('10:00');
    expect(screen.getByTestId('play-minitrack')).toHaveAttribute('data-barrier', '0');
    expect(screen.getByTestId('play-timer')).toHaveTextContent('30');
    expect(screen.getByRole('timer')).toBe(screen.getByTestId('play-timer')); // B10
    expect(screen.getByTestId('play-gate')).toHaveAttribute('data-open', 'false');
    expect(screen.queryByTestId('play-feedback')).toBeNull();
  });

  it('selecting does not submit; play-submit sends the selection and is re-enabled after a refusal', async () => {
    const user = userEvent.setup();
    let settle!: (ok: boolean) => void;
    const onAnswer = vi.fn(() => new Promise<boolean>((resolve) => (settle = resolve)));
    render(<QuestionScreen state={asked()} onAnswer={onAnswer} />);
    expect(screen.getByTestId('play-submit')).toBeDisabled();
    await user.click(screen.getByTestId('mc-option-1'));
    expect(screen.getByTestId('mc-option-1')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('mc-option-1')).toHaveAttribute('data-option-id', 'ob');
    expect(screen.getByTestId('mc-option-0')).toHaveAttribute('aria-pressed', 'false');
    expect(onAnswer).not.toHaveBeenCalled();
    await user.click(screen.getByTestId('play-submit'));
    expect(onAnswer).toHaveBeenCalledWith('q1', { type: 'mc', optionId: 'ob' });
    expect(screen.getByTestId('play-submit')).toBeDisabled();
    await act(async () => settle(false));
    expect(screen.getByTestId('play-submit')).toBeEnabled();
  });

  it('a same-id re-issue after a wrong answer remounts the card: the latch clears and the draft resets', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn().mockResolvedValue(true);
    const q = mcQuestion('q1');
    const { rerender } = render(<QuestionScreen state={asked(q)} onAnswer={onAnswer} />);
    await user.click(screen.getByTestId('mc-option-1'));
    await user.click(screen.getByTestId('play-submit'));
    expect(onAnswer).toHaveBeenCalledWith('q1', { type: 'mc', optionId: 'ob' });
    // No backups: the server re-issues the SAME id with a fresh deadline.
    const reissued = asked(
      q,
      result({}),
      { type: 'question', msg: questionMsg(q, { raceElapsedMs: 2_000 }), at: clockNow() },
    );
    rerender(<QuestionScreen state={reissued} onAnswer={onAnswer} />);
    expect(screen.getByTestId('mc-option-1')).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByTestId('mc-option-1'));
    expect(screen.getByTestId('play-submit')).toBeEnabled();
    await user.click(screen.getByTestId('play-submit'));
    expect(onAnswer).toHaveBeenCalledTimes(2);
  });

  it('names the penalty and the backup question after a wrong answer, for 2 s', () => {
    vi.useFakeTimers();
    const { rerender } = render(<QuestionScreen state={asked(mcQuestion(), result({}))} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('play-feedback')).toHaveAttribute('data-correct', 'false');
    expect(screen.getByTestId('play-feedback')).toHaveTextContent('Sai. +5 giây. Câu dự phòng.');
    expect(screen.getByTestId('play-penalty-tag')).toHaveTextContent('+5s');
    expect(screen.getByTestId('play-gate')).toHaveAttribute('data-open', 'false');
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByTestId('play-feedback')).toBeNull();
    expect(screen.queryByTestId('play-penalty-tag')).toBeNull();
    rerender(<QuestionScreen state={asked(mcQuestion(), result({ timedOut: true }))} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('play-feedback')).toHaveTextContent('Hết giờ. +5 giây. Câu dự phòng.');
    rerender(<QuestionScreen state={asked(mcQuestion(), result({ penaltyS: 0 }))} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('play-feedback')).toHaveTextContent('Sai. Câu dự phòng.');
    expect(screen.queryByTestId('play-penalty-tag')).toBeNull();
  });

  it('opens the gate and shows the points after a correct answer, then lowers it', () => {
    vi.useFakeTimers();
    const correct = result({ correct: true, barrier: 1, gained: 100, points: 100, penalties: 0, penaltyS: 0 });
    render(<QuestionScreen state={asked(mcQuestion(), correct)} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('play-gate')).toHaveAttribute('data-open', 'true');
    expect(screen.getByTestId('play-feedback')).toHaveAttribute('data-correct', 'true');
    expect(screen.getByTestId('play-feedback')).toHaveTextContent('+100');
    expect(screen.getByTestId('play-minitrack')).toHaveAttribute('data-barrier', '1');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('play-gate')).toHaveAttribute('data-open', 'false');
  });

  it('submits true/false and fill-in answers in their own shapes', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn(async () => true);
    const tf = mcQuestion('t1', { type: 'tf', options: [], prompt: 'The sun rises in the west.' });
    const { unmount } = render(<QuestionScreen state={asked(tf)} onAnswer={onAnswer} />);
    await user.click(screen.getByTestId('tf-false'));
    expect(screen.getByTestId('tf-false')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('tf-true')).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByTestId('play-submit'));
    expect(onAnswer).toHaveBeenLastCalledWith('t1', { type: 'tf', value: false });
    unmount();

    const fill = mcQuestion('f1', { type: 'fill', options: [], prompt: 'I ___ a student.' });
    render(<QuestionScreen state={asked(fill)} onAnswer={onAnswer} />);
    const input = screen.getByTestId('fill-input');
    expect(input).toHaveAttribute('autocapitalize', 'off');
    expect(input).toHaveAttribute('enterkeyhint', 'send');
    await user.type(input, '   ');
    expect(screen.getByTestId('play-submit')).toBeDisabled();
    await user.clear(input);
    await user.type(input, 'am{Enter}');
    expect(onAnswer).toHaveBeenLastCalledWith('f1', { type: 'fill', text: 'am' });
  });

  it('builds a word order by tapping, sends chips back, and keeps used tray slots as ghosts', async () => {
    const user = userEvent.setup();
    const onAnswer = vi.fn(async () => true);
    const order = mcQuestion('o1', { type: 'order', options: [], prompt: 'Make a sentence.', chips: ['to', 'school', 'I', 'go'] });
    render(<QuestionScreen state={asked(order)} onAnswer={onAnswer} />);
    for (const i of [2, 3, 0]) await user.click(screen.getByTestId(`order-chip-${i}`));
    expect(screen.getByTestId('order-rail-chip-0')).toHaveTextContent('I');
    expect(screen.getByTestId('order-chip-2')).toHaveAttribute('data-used', 'true');
    expect(screen.getByTestId('order-chip-2')).toBeDisabled();
    expect(screen.getByTestId('play-submit')).toBeDisabled();
    await user.click(screen.getByTestId('order-rail-chip-1')); // "go" goes back to the tray
    expect(screen.getByTestId('order-chip-3')).toHaveAttribute('data-used', 'false');
    for (const i of [1, 3]) await user.click(screen.getByTestId(`order-chip-${i}`));
    const rail = within(screen.getByTestId('order-rail')).getAllByRole('button').map((b) => b.textContent);
    expect(rail).toEqual(['I', 'to', 'school', 'go']);
    await user.click(screen.getByTestId('play-submit'));
    expect(onAnswer).toHaveBeenCalledWith('o1', { type: 'order', words: ['I', 'to', 'school', 'go'] });
  });

  it('cannot submit while offline or paused (B16)', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<QuestionScreen state={asked()} onAnswer={vi.fn()} />);
    await user.click(screen.getByTestId('mc-option-1'));
    expect(screen.getByTestId('play-submit')).toBeEnabled();
    rerender(<QuestionScreen state={{ ...asked(), offline: true }} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('play-submit')).toBeDisabled();
    rerender(<QuestionScreen state={{ ...asked(), paused: true }} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('play-submit')).toBeDisabled();
    rerender(<QuestionScreen state={asked()} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('play-submit')).toBeEnabled();
  });

  it('says the answer was not sent when the ack fails, until the next try (B16)', async () => {
    const user = userEvent.setup();
    const settles: ((ok: boolean) => void)[] = [];
    const onAnswer = vi.fn(() => new Promise<boolean>((resolve) => settles.push(resolve)));
    render(<QuestionScreen state={asked()} onAnswer={onAnswer} />);
    await user.click(screen.getByTestId('mc-option-1'));
    expect(screen.queryByTestId('play-send-failed')).toBeNull();
    await user.click(screen.getByTestId('play-submit'));
    await act(async () => settles[0](false));
    expect(screen.getByTestId('play-send-failed')).toHaveTextContent('Chưa gửi được. Bấm lại.');
    expect(screen.getByTestId('play-send-failed')).toHaveAttribute('role', 'alert');
    await user.click(screen.getByTestId('play-submit'));
    expect(screen.queryByTestId('play-send-failed')).toBeNull();
  });

  it('moves focus to the prompt of each new question card (B17)', () => {
    const q = mcQuestion('q1');
    const { rerender } = render(<QuestionScreen state={asked(q)} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('play-prompt')).toHaveFocus();
    expect(screen.getByTestId('play-prompt')).toHaveAttribute('tabindex', '-1');
    (document.activeElement as HTMLElement).blur();
    rerender(<QuestionScreen state={asked(mcQuestion('q2'))} onAnswer={vi.fn()} />);
    expect(screen.getByTestId('play-prompt')).toHaveFocus();
  });
});
