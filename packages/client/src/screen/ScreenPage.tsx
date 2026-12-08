import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { countdownDigit, raceRemainingMs, useClock, useNow } from '../race/useClock';
import { useWatchSession } from '../race/useWatchSession';
import { GO_HOLD_MS, finishedCount, podium, standings } from '../race/watchStore';
import { CarSymbols } from '../ui/CarSvg';
import { Podium } from './Podium';
import { RaceView } from './RaceView';
import { ScreenLobby } from './ScreenLobby';
import { createSound, soundCues, type SoundFrame } from './sound';
import './screen.css';

export function ScreenPage() {
  const { sessionId = '' } = useParams();
  const { t } = useTranslation();
  const { state, error, offline } = useWatchSession('screen', sessionId);
  const status = state.session?.status ?? null;
  const now = useNow(status === 'countdown' || status === 'running');
  const elapsed = useClock(state.clock);
  const sound = useMemo(() => createSound(), []);
  const [soundOn, setSoundOn] = useState(sound.enabled);

  const digit = status === 'countdown' && state.countdown ? countdownDigit(state.countdown.ms, now - state.countdown.at) : null;
  const go = status === 'running' && state.goAt !== null && now - state.goAt < GO_HOLD_MS;
  const remainingMs = state.session ? raceRemainingMs(state.session.raceLimitS, elapsed) : null;
  const finished = finishedCount(state);
  const frame: SoundFrame = { status, digit, go, finished, remainingMs };
  const prevFrame = useRef<SoundFrame | null>(null);
  useEffect(() => {
    if (prevFrame.current) for (const cue of soundCues(prevFrame.current, frame)) sound.play(cue);
    prevFrame.current = frame;
  });

  const players = Object.values(state.players);
  let body: ReactNode;
  if (error === 'unknown_session') body = <p className="screen-message">{t('screen.notFound')}</p>;
  else if (!state.session) body = <p className="screen-message">{t('screen.connecting')}</p>;
  else if (status === 'lobby') body = <ScreenLobby session={state.session} players={players} />;
  else if (digit !== null || go)
    body = (
      <div className="screen-countdown" data-testid="screen-countdown">
        <span key={go ? 'go' : digit} className="screen-countdown-digit">
          {go ? t('screen.go') : digit}
        </span>
      </div>
    );
  else if (status === 'ended') body = <Podium entries={podium(state)} />;
  else
    body = (
      <RaceView
        session={state.session}
        players={players}
        standings={standings(state)}
        remainingMs={remainingMs ?? 0}
        finished={finished}
        paused={status === 'paused'}
      />
    );

  return (
    <main className="screen" data-status={status ?? 'connecting'}>
      <CarSymbols />
      {body}
      {offline && state.session && (
        <p className="screen-offline" data-testid="screen-offline" role="status">
          {t('screen.offline')}
        </p>
      )}
      <button
        type="button"
        className="screen-sound"
        data-testid="screen-sound-toggle"
        aria-pressed={soundOn}
        onClick={() => {
          sound.setEnabled(!soundOn);
          setSoundOn(!soundOn);
        }}
      >
        {t('screen.sound')}
      </button>
    </main>
  );
}
