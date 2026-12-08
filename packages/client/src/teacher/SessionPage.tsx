import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { EVENTS, carIdentity, type PlayerProgress } from '@ioe-race/shared';
import { UNAUTHENTICATED_EVENT } from '../api/client';
import { errorText } from '../i18n';
import { raceRemainingMs, useClock } from '../race/useClock';
import { useWatchSession } from '../race/useWatchSession';
import { finishedCount, standings } from '../race/watchStore';
import { Button } from '../ui/Button';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { FixedDigits } from '../ui/FixedDigits';
import { Plate } from '../ui/Plate';
import { formatClock } from '../ui/format';
import { ResultsTable } from './ResultsTable';
import './session.css';

type Confirm = { kind: 'end' } | { kind: 'kick'; player: PlayerProgress } | null;

export function SessionPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { state, error, emit } = useWatchSession('teacher', id);
  const elapsed = useClock(state.clock);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const session = state.session;

  // The server forgot this teacher (expired or logged out elsewhere): same path as a REST 401,
  // RequireAuth redirects to the login page and remembers this URL.
  const expired = () => window.dispatchEvent(new Event(UNAUTHENTICATED_EVENT));
  useEffect(() => {
    if (error === 'unauthenticated') expired();
  }, [error]);

  async function run(event: string, payload: object = {}) {
    setActionError(null);
    const ack = await emit(event, payload);
    if (ack.ok) return;
    if (ack.error === 'unauthenticated') expired();
    else setActionError(ack.error);
  }

  function confirmed() {
    const c = confirm;
    setConfirm(null);
    if (c?.kind === 'kick') void run(EVENTS.hostKick, { playerId: c.player.id });
    else if (c?.kind === 'end') void run(EVENTS.hostEnd);
  }

  if (error) return <p role="alert">{error === 'unknown_session' ? t('host.notFound') : errorText(error)}</p>;
  if (!session) return <p>{t('host.connecting')}</p>;

  const status = session.status;
  const rows = standings(state);
  const live = status === 'countdown' || status === 'running' || status === 'paused';

  return (
    <section className="host" data-status={status}>
      <header className="host-header">
        <h1 className="t-headline">{session.quizTitle}</h1>
        <span className="host-status t-label" data-testid="host-status" data-status={status}>
          {t(`host.status.${status}`)}
        </span>
      </header>
      {actionError && <p role="alert">{errorText(actionError)}</p>}

      {status === 'lobby' && (
        <div className="host-lobby">
          <p className="t-label">{t('host.pin')}</p>
          <p className="host-pin" data-testid="host-pin">
            <FixedDigits value={session.pin} />
          </p>
          <p className="t-label">{t('host.joinUrl')}</p>
          <p className="t-title" data-testid="host-join-url">
            {session.joinUrls[0]}
          </p>
          {session.joinUrls.length > 1 && (
            <>
              <p className="t-label">{t('host.otherUrls')}</p>
              <ul className="host-urls">
                {session.joinUrls.slice(1).map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </>
          )}
          <a className="host-link" data-testid="host-open-screen" href={`/screen/${session.id}`} target="_blank" rel="noopener">
            {t('host.openScreen')}
          </a>
          <p className="t-label">{t('host.players')}</p>
          <p data-testid="host-player-count">
            <FixedDigits value={String(rows.length)} />
          </p>
          <Button variant="primary" data-testid="host-start" disabled={rows.length === 0} onClick={() => void run(EVENTS.hostStart)}>
            {t('host.start')}
          </Button>
        </div>
      )}

      {live && (
        <div className="host-controls">
          <p className="t-label">{t('host.clock')}</p>
          <p className="host-clock" data-testid="host-clock">
            <FixedDigits value={formatClock(raceRemainingMs(session.raceLimitS, elapsed))} />
          </p>
          <p className="t-label">{t('host.finished')}</p>
          <p>
            <FixedDigits value={`${finishedCount(state)}/${rows.length}`} />
          </p>
          {status === 'paused' ? (
            <Button variant="primary" data-testid="host-resume" onClick={() => void run(EVENTS.hostResume)}>
              {t('host.resume')}
            </Button>
          ) : (
            <Button variant="secondary" data-testid="host-pause" disabled={status !== 'running'} onClick={() => void run(EVENTS.hostPause)}>
              {t('host.pause')}
            </Button>
          )}
          <Button variant="danger" data-testid="host-end" onClick={() => setConfirm({ kind: 'end' })}>
            {t('host.end')}
          </Button>
        </div>
      )}

      {status !== 'ended' &&
        (rows.length === 0 ? (
          <p>{t('host.noPlayers')}</p>
        ) : (
          <table className="host-grid">
            <thead>
              <tr>
                <th>{t('host.columns.player')}</th>
                <th>{t('host.columns.barriers')}</th>
                <th>{t('host.columns.penalties')}</th>
                <th>{t('host.columns.state')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const n = carIdentity(p.carIndex).number;
                const done = p.finishMs !== null;
                const label = done ? 'finished' : p.connected ? 'driving' : 'offline';
                return (
                  <tr key={p.id} data-testid={`host-player-${n}`} data-barrier={p.barrier} data-connected={String(p.connected)}>
                    <td>
                      <Plate carIndex={p.carIndex} nickname={p.nickname} size="sm" connected={p.connected} finished={done} />
                    </td>
                    <td>
                      <span className="host-ticks" style={{ '--done': p.barrier, '--total': session.barrierCount } as CSSProperties} aria-hidden />
                      <FixedDigits value={`${p.barrier}/${session.barrierCount}`} />
                    </td>
                    <td>{p.penalties}</td>
                    <td>{t(`host.state.${label}`)}</td>
                    <td>
                      <Button variant="secondary" data-testid={`host-kick-${n}`} onClick={() => setConfirm({ kind: 'kick', player: p })}>
                        {t('host.kick')}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ))}

      {status === 'ended' && <ResultsTable sessionId={session.id} barrierCount={session.barrierCount} />}

      <ConfirmDialog
        open={confirm !== null}
        danger
        title={confirm?.kind === 'kick' ? t('host.kickTitle', { name: confirm.player.nickname }) : t('host.endTitle')}
        body={confirm?.kind === 'kick' ? t('host.kickBody') : t('host.endBody')}
        confirmLabel={confirm?.kind === 'kick' ? t('host.kick') : t('host.end')}
        onConfirm={confirmed}
        onCancel={() => setConfirm(null)}
      />
    </section>
  );
}
