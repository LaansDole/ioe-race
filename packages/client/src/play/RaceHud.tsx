import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { PublicPlayer } from '@ioe-race/shared';
import { CarSvg } from '../ui/CarSvg';
import { FixedDigits } from '../ui/FixedDigits';
import { formatClock } from '../ui/format';
import { Plate } from '../ui/Plate';

/** Above this many barriers the mini-track draws a continuous rail with only the current post. */
const MAX_TICKS = 15;
/** Enough 14 px bands at a 28 px pitch to cover a 430 px phone. */
const GATE_BANDS = 18;

export function HudBar({
  player,
  barrier,
  barrierCount,
  raceRemainingMs,
  penaltyS,
}: {
  player: PublicPlayer;
  barrier: number;
  barrierCount: number;
  raceRemainingMs: number;
  penaltyS: number | null;
}) {
  const { t } = useTranslation();
  return (
    <header className="hud-bar on-ink">
      <div className="hud-plate" data-testid="play-plate">
        <Plate carIndex={player.carIndex} nickname={player.nickname} size="md" />
      </div>
      <div className="hud-fact" data-testid="play-barrier-counter">
        <span className="t-label">{t('play.barrier')}</span>
        <FixedDigits className="t-numeral" value={`${barrier}/${barrierCount}`} />
      </div>
      <div className="hud-fact hud-clock" data-testid="play-race-clock">
        <span className="t-label">{t('play.raceClock')}</span>
        <FixedDigits className="t-numeral" value={formatClock(raceRemainingMs)} />
        {penaltyS !== null && penaltyS > 0 && (
          <span className="penalty-tag t-numeral" data-testid="play-penalty-tag">
            {t('play.penaltyTag', { s: penaltyS })}
          </span>
        )}
      </div>
    </header>
  );
}

export function MiniTrack({ barrier, barrierCount, carIndex }: { barrier: number; barrierCount: number; carIndex: number }) {
  const all = Array.from({ length: barrierCount }, (_, i) => i + 1);
  const ticks = barrierCount <= MAX_TICKS ? all : all.filter((k) => k === barrier + 1);
  return (
    <div
      className="minitrack"
      data-testid="play-minitrack"
      data-barrier={barrier}
      style={{ '--x': barrier, '--n': barrierCount } as CSSProperties}
    >
      {ticks.map((k) => (
        <span
          key={k}
          className="minitrack-tick"
          data-state={k <= barrier ? 'passed' : k === barrier + 1 ? 'current' : 'ahead'}
          style={{ left: `calc(${k} / ${barrierCount + 1} * 100%)` }}
        />
      ))}
      <span className="minitrack-chequer" />
      <div className="minitrack-car">
        <CarSvg carIndex={carIndex} view="side" />
      </div>
    </div>
  );
}

export function TimerBar({
  questionId,
  remainingMs,
  timerS,
  paused,
}: {
  questionId: string;
  remainingMs: number;
  timerS: number;
  paused: boolean;
}) {
  const { t } = useTranslation();
  // The bar is one CSS animation over the time left when the question arrived; it is never driven per tick.
  const [remainingAtMount] = useState(() => remainingMs);
  const s = Math.ceil(remainingMs / 1000);
  return (
    <div className="timer" data-testid="play-timer" role="timer" aria-label={t('play.timer', { s })}>
      <div className="timer-track">
        <div
          key={questionId}
          className="timer-fill"
          style={
            {
              '--from': remainingAtMount / (timerS * 1000),
              animationDuration: `${remainingAtMount}ms`,
              animationPlayState: paused ? 'paused' : 'running',
            } as CSSProperties
          }
        />
      </div>
      <FixedDigits className="t-numeral" value={String(s)} />
    </div>
  );
}

export function BoomGate({ open }: { open: boolean }) {
  return (
    <div className="gate-row">
      <div className="gate" data-testid="play-gate" data-open={String(open)}>
        {/* The red bands are elements, not a gradient (No Fake Depth Rule). */}
        <span className="gate-bands" aria-hidden="true">
          {Array.from({ length: GATE_BANDS }, (_, i) => (
            <i key={i} />
          ))}
        </span>
      </div>
    </div>
  );
}
