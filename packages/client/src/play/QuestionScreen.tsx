import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnswerInput } from '@ioe-race/shared';
import { feedbackVisible, gateOpen, questionRemainingMs, type PlayerState } from '../race/playerStore';
import { raceRemainingMs, useClock, useNow } from '../race/useClock';
import { Button } from '../ui/Button';
import { promptParts } from './answerDraft';
import { FillAnswer, McAnswer, OrderAnswer, TfAnswer } from './answers';
import { BoomGate, HudBar, MiniTrack, TimerBar } from './RaceHud';
import './play.css';

const ANSWERS = { mc: McAnswer, tf: TfAnswer, fill: FillAnswer, order: OrderAnswer } as const;

export interface QuestionScreenProps {
  state: PlayerState;
  onAnswer(questionId: string, answer: AnswerInput): Promise<boolean>;
}

export function QuestionScreen({ state, onAnswer }: QuestionScreenProps) {
  const { t } = useTranslation();
  const now = useNow();
  const elapsed = useClock(state.clock);
  const { question: msg, session, player, feedback } = state;
  if (!msg || !session || !player) return null;
  const showFeedback = feedbackVisible(feedback, now);
  const penaltyS = showFeedback && feedback && !feedback.correct && feedback.penaltyS > 0 ? feedback.penaltyS : null;

  return (
    <section className="question-screen">
      <HudBar
        player={player}
        barrier={state.barrier}
        barrierCount={session.barrierCount}
        raceRemainingMs={raceRemainingMs(session.raceLimitS, elapsed)}
        penaltyS={penaltyS}
      />
      <MiniTrack barrier={state.barrier} barrierCount={session.barrierCount} carIndex={player.carIndex} />
      <TimerBar
        key={`timer-${msg.question.id}:${state.deadlineMs}`}
        questionId={msg.question.id}
        remainingMs={questionRemainingMs(state, elapsed)}
        timerS={msg.question.timerS}
        paused={state.paused}
      />
      <BoomGate open={gateOpen(feedback, now)} />
      {showFeedback && feedback && (
        <p className="feedback" data-testid="play-feedback" data-correct={String(feedback.correct)} role="status">
          {feedback.correct
            ? t('play.feedback.correct', { points: feedback.gained })
            : t(`play.feedback.${feedback.timedOut ? 'timeout' : 'wrong'}${feedback.penaltyS > 0 ? '' : 'NoPenalty'}`, {
                s: feedback.penaltyS,
              })}
        </p>
      )}
      {/* The card remounts per question, so its own nodes never reach a live region;
          this persistent one announces each new prompt to screen readers. */}
      <p className="sr-only" aria-live="polite">
        {promptParts(msg.question.prompt).map((part, i) => (
          <span key={i}>{part.kind === 'blank' ? t('play.blank') : part.text}</span>
        ))}
      </p>
      {/* Keyed per delivery (id + deadline): the server legitimately re-issues the same
          question id when a barrier has no backups, and the card must remount to reset
          the pending latch and the draft. A reconnect re-send keeps the deadline, so an
          in-progress draft survives it. */}
      <QuestionCard key={`${msg.question.id}:${state.deadlineMs}`} state={state} onAnswer={onAnswer} />
    </section>
  );
}

/** Remounts per question id, which resets the draft and the pending flag. */
function QuestionCard({ state, onAnswer }: QuestionScreenProps) {
  const { t } = useTranslation();
  const q = state.question!.question;
  const [draft, setDraft] = useState<AnswerInput | null>(null);
  const [pending, setPending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  // The server would refuse (paused) or never hear (offline): the banner or overlay says why.
  const blocked = state.offline || state.paused;
  // The card remounts per question and the old focus target is gone with it: start each question at its prompt.
  const promptRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => promptRef.current?.focus({ preventScroll: true }), []);
  const Answer = ANSWERS[q.type];
  // A card entering after a wrong answer or timeout slides in from the right; after a correct one it rises.
  const enter = state.feedback && !state.feedback.correct ? 'backup' : 'next';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft || pending || blocked) return;
    setPending(true);
    setSendFailed(false);
    // On success the server's next `question` remounts this card, so pending is only reset on refusal.
    if (!(await onAnswer(q.id, draft))) {
      setPending(false);
      setSendFailed(true);
    }
  }

  return (
    <form className="question-card" data-testid="play-question" data-question-id={q.id} data-type={q.type} data-enter={enter} onSubmit={submit}>
      <p className="t-title" data-testid="play-prompt" tabIndex={-1} ref={promptRef}>
        {promptParts(q.prompt).map((part, i) =>
          part.kind === 'blank' ? <span key={i} className="blank" aria-hidden="true" /> : <span key={i}>{part.text}</span>,
        )}
      </p>
      <Answer question={q} value={draft} onChange={setDraft} disabled={pending} />
      {/* One pinned block: the notice must stay in view with the button it refers to. */}
      <div className="question-actions">
        {sendFailed && (
          <p className="send-failed" data-testid="play-send-failed" role="alert">
            {t('play.sendFailed')}
          </p>
        )}
        <Button type="submit" variant="primary" data-testid="play-submit" disabled={!draft || pending || blocked}>
          {t('play.submit')}
        </Button>
      </div>
    </form>
  );
}
