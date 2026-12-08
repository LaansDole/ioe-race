import { useTranslation } from 'react-i18next';
import type { FinishedMsg, PublicPlayer, ResultRow } from '@ioe-race/shared';
import { countdownDigit, useNow } from '../race/useClock';
import { Button } from '../ui/Button';
import { CarSvg } from '../ui/CarSvg';
import { Chequer } from '../ui/Chequer';
import { FixedDigits } from '../ui/FixedDigits';
import { formatTime } from '../ui/format';
import { Plate } from '../ui/Plate';

export function WaitingScreen({ player, quizTitle }: { player: PublicPlayer; quizTitle: string }) {
  const { t } = useTranslation();
  return (
    <section className="phase" data-testid="play-waiting">
      <CarSvg className="phase-car" carIndex={player.carIndex} view="side" />
      <div data-testid="play-plate">
        <Plate carIndex={player.carIndex} nickname={player.nickname} size="md" />
      </div>
      <h1 className="t-title">{quizTitle}</h1>
      <p>{t('play.waiting')}</p>
      <p className="phase-hint">{t('play.waitingHint')}</p>
    </section>
  );
}

/** 3, 2, 1 only: the phone cuts to the question the moment it arrives. */
export function CountdownScreen({ ms, at }: { ms: number; at: number }) {
  const now = useNow();
  const digit = countdownDigit(ms, now - at);
  return (
    <section className="phase" data-testid="play-countdown">
      <span key={digit} className="count-digit t-display">
        {digit}
      </span>
    </section>
  );
}

export function FinishedScreen({ player, finished }: { player: PublicPlayer; finished: FinishedMsg }) {
  const { t } = useTranslation();
  return (
    <section className="phase phase--finish" data-testid="play-finished">
      <Chequer className="phase-chequer" />
      <h1 className="phase-heading t-display">{t('play.finished')}</h1>
      <dl className="phase-facts">
        <div>
          <dt className="t-label">{t('play.rank')}</dt>
          <dd className="t-display" data-testid="play-finished-rank">
            <FixedDigits value={String(finished.rank)} />
          </dd>
        </div>
        <div>
          <dt className="t-label">{t('play.totalTime')}</dt>
          <dd className="t-numeral" data-testid="play-finished-time">
            <FixedDigits value={formatTime(finished.totalTimeMs)} />
          </dd>
        </div>
        <div>
          <dt className="t-label">{t('play.points')}</dt>
          <dd className="t-numeral">
            <FixedDigits value={String(finished.points)} />
          </dd>
        </div>
      </dl>
      <Plate carIndex={player.carIndex} nickname={player.nickname} size="md" finished />
      <p className="phase-hint">{t('play.finishedHint')}</p>
    </section>
  );
}

export function FinalScreen({
  player,
  results,
  barrierCount,
  onDone,
}: {
  player: PublicPlayer;
  results: ResultRow[];
  barrierCount: number;
  onDone(): void;
}) {
  const { t } = useTranslation();
  const own = results.find((r) => r.playerId === player.id);
  return (
    <section className="phase" data-testid="play-final">
      <h1 className="t-label">{t('play.finalRank')}</h1>
      <span className="t-display" data-testid="play-final-rank">
        {own ? <FixedDigits value={String(own.rank)} /> : '—'}
      </span>
      <ol className="final-list" aria-label={t('play.final')}>
        {results.map((row) => (
          <li key={row.playerId} className="final-row" data-own={String(row.playerId === player.id)}>
            <FixedDigits className="t-numeral" value={String(row.rank)} />
            <Plate carIndex={row.carIndex} nickname={row.nickname} size="sm" finished={row.finishMs !== null} />
            {row.playerId === player.id && <span className="t-label">{t('play.you')}</span>}
            <span className="final-time">
              {row.totalTimeMs !== null ? (
                <FixedDigits value={formatTime(row.totalTimeMs)} />
              ) : (
                t('play.barriers', { n: row.barrier, total: barrierCount })
              )}
            </span>
          </li>
        ))}
      </ol>
      <Button onClick={onDone}>{t('play.joinAnother')}</Button>
    </section>
  );
}

export function KickedScreen({ onDone }: { onDone(): void }) {
  const { t } = useTranslation();
  return (
    <section className="phase phase--paper" data-testid="play-kicked">
      <h1 className="t-title">{t('play.kicked')}</h1>
      <Button onClick={onDone}>{t('play.joinAnother')}</Button>
    </section>
  );
}

export function PausedOverlay() {
  const { t } = useTranslation();
  return (
    <div className="paused-overlay" data-testid="play-paused" role="status">
      <div className="paused-band">
        <p className="t-headline">{t('play.paused')}</p>
        <p>{t('play.pausedHint')}</p>
      </div>
    </div>
  );
}

/** A stored player on a fresh page load: on a shared phone it may be the previous student. */
export function ResumePrompt({ nickname, onContinue, onNew }: { nickname: string; onContinue(): void; onNew(): void }) {
  const { t } = useTranslation();
  return (
    <section className="join" data-testid="play-resume">
      <div className="join-form">
        <h1 className="t-headline">{t('play.resumeTitle')}</h1>
        <div>
          <p>{t('play.resumeBody')}</p>
          <p className="t-title resume-name">{nickname}</p>
        </div>
        <Button variant="primary" data-testid="play-resume-continue" onClick={onContinue}>
          {t('play.resumeContinue')}
        </Button>
        <Button data-testid="play-resume-new" onClick={onNew}>
          {t('play.resumeNew')}
        </Button>
      </div>
    </section>
  );
}

export function OfflineBanner() {
  const { t } = useTranslation();
  return (
    <p className="offline-banner" data-testid="play-offline" role="status">
      {t('play.offline')}
    </p>
  );
}
