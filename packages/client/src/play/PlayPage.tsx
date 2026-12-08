import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CarSymbols } from '../ui/CarSvg';
import { JoinPage } from './JoinPage';
import {
  CountdownScreen,
  FinalScreen,
  FinishedScreen,
  KickedScreen,
  OfflineBanner,
  PausedOverlay,
  ResumePrompt,
  WaitingScreen,
} from './PhaseScreens';
import { QuestionScreen } from './QuestionScreen';
import { loadStoredPlayer, usePlayerSession } from './usePlayerSession';
import './play.css';

export function PlayPage() {
  const [params] = useSearchParams();
  const { state, join, answer, reset, pendingResume, continueResume, joinAsNew } = usePlayerSession();
  const [initialPin] = useState(() => (params.get('pin') ?? loadStoredPlayer()?.pin ?? '').replace(/\D/g, '').slice(0, 6));
  const { phase, player, session } = state;
  const live = phase !== 'join' && phase !== 'kicked' && phase !== 'final';

  return (
    <main className="play" data-phase={phase}>
      <CarSymbols />
      {state.offline && live && <OfflineBanner />}
      {phase === 'join' &&
        (pendingResume ? (
          <ResumePrompt nickname={pendingResume.nickname ?? ''} onContinue={continueResume} onNew={joinAsNew} />
        ) : (
          <JoinPage initialPin={initialPin} error={state.error} onJoin={join} />
        ))}
      {phase === 'waiting' && player && session && <WaitingScreen player={player} quizTitle={session.quizTitle} />}
      {phase === 'countdown' && state.countdown && <CountdownScreen ms={state.countdown.ms} at={state.countdown.at} />}
      {phase === 'question' && <QuestionScreen state={state} onAnswer={answer} />}
      {phase === 'finished' && player && state.finished && <FinishedScreen player={player} finished={state.finished} />}
      {phase === 'final' && player && state.results && session && (
        <FinalScreen player={player} results={state.results} barrierCount={session.barrierCount} onDone={reset} />
      )}
      {phase === 'kicked' && <KickedScreen onDone={reset} />}
      {state.paused && (phase === 'question' || phase === 'waiting') && <PausedOverlay />}
    </main>
  );
}
