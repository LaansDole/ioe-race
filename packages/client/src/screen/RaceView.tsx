import { useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { carIdentity, type PlayerProgress, type SessionInfo } from '@ioe-race/shared';
import { CarSvg } from '../ui/CarSvg';
import { Chequer, GateBands } from '../ui/Chequer';
import { FixedDigits } from '../ui/FixedDigits';
import { formatClock } from '../ui/format';
import { Plate } from '../ui/Plate';
import { carX, trackLayout, type TrackLayout } from './trackLayout';
import { useFlip } from './useFlip';

export function RaceView({
  session,
  players,
  standings,
  remainingMs,
  finished,
  paused,
}: {
  session: SessionInfo;
  players: PlayerProgress[];
  standings: PlayerProgress[];
  remainingMs: number;
  finished: number;
  paused: boolean;
}) {
  const { t } = useTranslation();
  // Lanes stay put while this view is open: each layout builds on the last one (kick = gap).
  const lastLayout = useRef<TrackLayout | undefined>(undefined);
  const layout = trackLayout(players, session.barrierCount, lastLayout.current);
  lastLayout.current = layout;
  return (
    <section className="race" data-testid="screen-race">
      <header className="race-hud">
        <div className="race-fact">
          <span className="t-label">{t('screen.raceClock')}</span>
          <span className="race-clock t-numeral" data-testid="screen-clock">
            <FixedDigits value={formatClock(remainingMs)} />
          </span>
        </div>
        <div className="race-fact">
          <span className="t-label">{t('screen.finished')}</span>
          <span className="race-clock t-numeral" data-testid="screen-finished-count">
            <FixedDigits value={`${finished}/${players.length}`} />
          </span>
        </div>
        <div className="race-fact race-fact--pin">
          <span className="t-label">{t('screen.pin')}</span>
          <FixedDigits className="t-numeral" value={session.pin} />
        </div>
      </header>
      {/* data-density lets CSS give furniture rows back to the lanes at 25-40 cars
          (Density Step Rule): the surface is the scarce resource there. */}
      <div className="race-track-region" data-density={layout.density}>
        <RaceTrack players={players} barrierCount={session.barrierCount} layout={layout} />
        {paused && (
          <div className="race-paused" data-testid="screen-paused">
            <p className="t-headline">{t('screen.paused')}</p>
          </div>
        )}
      </div>
      <TopFive standings={standings} />
    </section>
  );
}

function RaceTrack({
  players,
  barrierCount,
  layout,
}: {
  players: PlayerProgress[];
  barrierCount: number;
  layout: TrackLayout;
}) {
  const { t } = useTranslation();
  const gates = Array.from({ length: barrierCount }, (_, i) => i + 1);
  const at = (k: number): CSSProperties => ({ left: `calc(${k} / ${barrierCount + 1} * 100%)` });
  return (
    <div
      className="track"
      data-testid="screen-track"
      data-density={layout.density}
      style={{ '--lanes': layout.lanes, '--n': barrierCount } as CSSProperties}
    >
      <div className="track-numbers" aria-hidden="true">
        {layout.gateLabels.map((k) => (
          <span key={k} className="t-numeral" style={at(k)}>
            {k}
          </span>
        ))}
      </div>
      <div className="track-surface">
        {Array.from({ length: layout.lanes }, (_, lane) => (
          <div key={lane} className="track-lane" />
        ))}
        <div className="track-start" />
        {gates.map((k) => (
          <div key={k} className="track-gate" style={at(k)}>
            <GateBands />
          </div>
        ))}
        <Chequer className="track-finish" square={16} />
        {players.map((p) => {
          const { number } = carIdentity(p.carIndex);
          const x = carX(p.barrier, barrierCount);
          return (
            <div
              key={p.id}
              className="track-car"
              data-testid={`screen-car-${number}`}
              data-barrier={p.barrier}
              data-parked={x === barrierCount}
              style={{ '--x': x, '--lane': layout.laneOf[p.id] } as CSSProperties}
            >
              <CarSvg carIndex={p.carIndex} view="top" hollow={!p.connected} />
              <span className="track-car-label">
                <span className="track-car-number t-numeral">{number}</span>
                {layout.density === 'name' && <span className="track-car-name">{p.nickname}</span>}
              </span>
            </div>
          );
        })}
      </div>
      <div className="track-captions t-label">
        <span>{t('screen.start')}</span>
        <span>{t('screen.finish')}</span>
      </div>
    </div>
  );
}

/** The ranked sidebar is the top 5 only: nothing below rank 5 is ever rendered. */
export function TopFive({ standings }: { standings: PlayerProgress[] }) {
  const { t } = useTranslation();
  const top5 = standings.slice(0, 5);
  const flip = useFlip(top5.map((p) => p.id));
  return (
    <aside className="top5">
      <h2 className="t-label">{t('screen.leaders')}</h2>
      <ol>
        {top5.map((p, i) => (
          <li
            key={p.id}
            className="flip-row"
            ref={flip(p.id)}
            data-testid={`screen-top-${i + 1}`}
            data-number={carIdentity(p.carIndex).number}
          >
            <span className="top5-rank t-numeral">{i + 1}</span>
            <Plate carIndex={p.carIndex} nickname={p.nickname} size="lg" connected={p.connected} finished={p.finishMs !== null} />
          </li>
        ))}
      </ol>
    </aside>
  );
}
