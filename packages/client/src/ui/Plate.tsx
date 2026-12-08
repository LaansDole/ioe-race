import { carIdentity, type CarLivery } from '@ioe-race/shared';
import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import './Plate.css';

/** Livery marks inside the 20 by 20 chip, drawn in paper and clipped to the circle. */
const CHIP_LIVERY: Record<CarLivery, ReactNode> = {
  solid: null,
  centre: <rect x="7" y="0" width="6" height="20" />,
  twin: (
    <>
      <rect x="5" y="0" width="3" height="20" />
      <rect x="12" y="0" width="3" height="20" />
    </>
  ),
  split: <rect x="0" y="0" width="10" height="20" />,
  sash: <rect x="7.5" y="-4" width="5" height="28" transform="rotate(-12 10 10)" />,
};

export function Plate({
  carIndex,
  nickname,
  size = 'md',
  connected = true,
  finished = false,
}: {
  carIndex: number;
  nickname: string;
  size?: 'sm' | 'md' | 'lg';
  connected?: boolean;
  finished?: boolean;
}) {
  const { t } = useTranslation();
  const clipId = useId();
  const { number, body, livery } = carIdentity(carIndex);
  return (
    <span
      className="plate"
      data-number={number}
      data-body={body}
      data-livery={livery}
      data-size={size}
      data-connected={String(connected)}
      data-finished={String(finished)}
    >
      <svg className="plate-chip" viewBox="0 0 20 20" aria-hidden="true" style={{ color: `var(--car-${body})` }}>
        <clipPath id={clipId}>
          <circle cx="10" cy="10" r="8" />
        </clipPath>
        {connected && (
          <>
            <circle cx="10" cy="10" r="8" fill="currentColor" />
            <g fill="var(--paper)" clipPath={`url(#${clipId})`}>
              {CHIP_LIVERY[livery]}
            </g>
          </>
        )}
        <circle
          cx="10"
          cy="10"
          r="8"
          fill="none"
          stroke="var(--ink)"
          strokeWidth="2"
          strokeDasharray={connected ? undefined : '3 2'}
        />
        {size === 'lg' && (
          <text className="plate-initial" x="10" y="10" textAnchor="middle" dominantBaseline="central">
            {[...nickname][0]}
          </text>
        )}
      </svg>
      <span className="plate-number t-numeral">{number}</span>
      <span className="plate-divider" aria-hidden="true" />
      <span className="plate-name" title={nickname}>
        {nickname}
      </span>
      {!connected && <span className="sr-only">{t('common.offline')}</span>}
      {finished && (
        <svg className="plate-flag" viewBox="0 0 14 10" role="img" aria-label={t('common.finished')}>
          <rect x="0.5" y="0.5" width="13" height="9" fill="var(--paper)" stroke="var(--ink)" />
          <path d="M1 1h3v4H1zM7 1h3v4H7zM4 5h3v4H4zM10 5h3v4h-3z" fill="var(--ink)" />
        </svg>
      )}
    </span>
  );
}
