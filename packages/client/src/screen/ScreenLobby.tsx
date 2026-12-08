import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { carIdentity, type PublicPlayer, type SessionInfo } from '@ioe-race/shared';
import { CarSvg } from '../ui/CarSvg';
import { FixedDigits } from '../ui/FixedDigits';
import { Plate } from '../ui/Plate';
import { QR_QUIET, qrPath } from './qr';

export function ScreenLobby({ session, players }: { session: SessionInfo; players: PublicPlayer[] }) {
  const count = players.length;
  const { t } = useTranslation();
  const joinUrl = session.joinUrls[0];
  const { size, d } = qrPath(joinUrl);
  const box = size + 2 * QR_QUIET;
  return (
    <section className="lobby" data-testid="screen-lobby">
      <div className="lobby-join">
        <div className="lobby-pin">
          <p className="t-label">{t('screen.joinOnPhone')}</p>
          <p className="t-label">{t('screen.pin')}</p>
          <span className="lobby-pin-plate t-display" data-testid="screen-pin">
            <FixedDigits value={session.pin} />
          </span>
          <p className="lobby-url t-title" data-testid="screen-join-url">
            {joinUrl}
          </p>
        </div>
        {/* Ink on paper with a 4-module quiet zone; never tinted. */}
        <svg
          className="lobby-qr"
          data-testid="screen-qr"
          role="img"
          aria-label={t('screen.qr')}
          viewBox={`${-QR_QUIET} ${-QR_QUIET} ${box} ${box}`}
          shapeRendering="crispEdges"
        >
          <rect x={-QR_QUIET} y={-QR_QUIET} width={box} height={box} fill="var(--paper)" />
          <path d={d} fill="var(--ink)" />
        </svg>
        <div className="lobby-count">
          <p className="t-label">{t('screen.cars')}</p>
          <span className="t-display" data-testid="screen-player-count">
            <FixedDigits value={String(players.length)} />
          </span>
        </div>
      </div>
      {players.length === 0 ? (
        <p className="lobby-waiting t-title">{t('screen.waiting')}</p>
      ) : (
        // Columns step with the player count, but plate type never falls under the
        // projector's 2.8u floor (screen.css clamps it); 50 cars still fit in seven rows.
        <div
          className="lobby-cars"
          style={{ '--cols': count <= 12 ? 4 : count <= 24 ? 6 : 8 } as CSSProperties}
        >
          {players.map((p) => (
            <div key={p.id} className="lobby-car" data-testid={`screen-lobby-car-${carIdentity(p.carIndex).number}`}>
              <CarSvg carIndex={p.carIndex} view="side" hollow={!p.connected} />
              <Plate carIndex={p.carIndex} nickname={p.nickname} size="md" connected={p.connected} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
