import { CAR_LIVERIES, carIdentity, type CarLivery } from '@ioe-race/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import './CarSvg.css';

export function CarSvg({
  carIndex,
  view,
  hollow = false,
  className,
}: {
  carIndex: number;
  view: 'top' | 'side';
  hollow?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  const { number, body, livery } = carIdentity(carIndex);
  const [cx, cy] = view === 'top' ? [62, 22] : [56, 20];
  return (
    <svg
      className={['car', hollow && 'car--hollow', className].filter(Boolean).join(' ')}
      viewBox={view === 'top' ? '0 0 96 44' : '0 0 120 44'}
      role="img"
      aria-label={t('common.car', { number })}
      data-body={body}
      data-livery={livery}
      data-hollow={String(hollow)}
      style={{ color: `var(--car-${body})` }}
    >
      <use href={`#car-${view}`} />
      <use href={`#livery-${view}-${livery}`} />
      <circle className="car-roundel" cx={cx} cy={cy} r="9" />
      <text className="car-number" x={cx} y={cy} textAnchor="middle" dominantBaseline="central">
        {number}
      </text>
    </svg>
  );
}

const keyline = { stroke: 'var(--ink)', strokeWidth: 2, vectorEffect: 'non-scaling-stroke' } as const;

// Paper bands laid inside the body outline. The sash leans 12 degrees (One Slant Rule).
const LIVERY_TOP: Record<CarLivery, ReactNode> = {
  solid: null,
  centre: <rect x="6" y="17" width="84" height="10" />,
  twin: (
    <>
      <rect x="6" y="13" width="82" height="4" />
      <rect x="6" y="27" width="82" height="4" />
    </>
  ),
  split: <path d="M10 7H34V37H10A5 5 0 0 1 5 32V12A5 5 0 0 1 10 7Z" />,
  sash: <path d="M70 7H82L75.6 37H63.6Z" />,
};

const LIVERY_SIDE: Record<CarLivery, ReactNode> = {
  solid: null,
  centre: <rect x="9" y="21" width="103" height="5" />,
  twin: (
    <>
      <rect x="9" y="19.5" width="103" height="2.5" />
      <rect x="9" y="25" width="103" height="2.5" />
    </>
  ),
  split: <path d="M8 31V22Q8 19 13 18L36 16H40V31Z" />,
  sash: <path d="M80 17L92 18L89 31H77Z" />,
};

/** The sprite. Render once on any page that shows cars. */
export function CarSymbols() {
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <defs>
        <symbol id="car-top" viewBox="0 0 96 44">
          <path
            d="M14 3h8v4h-8zM66 3h8v4h-8zM14 37h8v4h-8zM66 37h8v4h-8z"
            fill="var(--ink)"
            stroke="var(--ink)"
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M10 6H80A12 12 0 0 1 92 18V26A12 12 0 0 1 80 38H10A6 6 0 0 1 4 32V12A6 6 0 0 1 10 6Z"
            fill="currentColor"
            {...keyline}
          />
          <path d="M34 12H51Q58 14 58 22Q58 30 51 32H34Q31 22 34 12Z" fill="var(--ink-2)" />
        </symbol>
        <symbol id="car-side" viewBox="0 0 120 44">
          <path
            d="M6 29V22Q6 18 13 17L36 15L43 8H65Q69 8 76 15L104 18Q114 20 114 26V29Q114 32 111 32H9Q6 32 6 29Z"
            fill="currentColor"
            strokeLinejoin="round"
            {...keyline}
          />
          <path d="M45 10.5H64Q67 11 72 16H40Z" fill="var(--ink-2)" />
          <circle cx="28" cy="34" r="8" fill="var(--ink)" />
          <circle cx="92" cy="34" r="8" fill="var(--ink)" />
          <circle cx="28" cy="34" r="3" fill="var(--paper)" />
          <circle cx="92" cy="34" r="3" fill="var(--paper)" />
        </symbol>
        {CAR_LIVERIES.map((livery) => (
          <symbol key={`top-${livery}`} id={`livery-top-${livery}`} viewBox="0 0 96 44" fill="var(--paper)">
            {LIVERY_TOP[livery]}
          </symbol>
        ))}
        {CAR_LIVERIES.map((livery) => (
          <symbol key={`side-${livery}`} id={`livery-side-${livery}`} viewBox="0 0 120 44" fill="var(--paper)">
            {LIVERY_SIDE[livery]}
          </symbol>
        ))}
      </defs>
    </svg>
  );
}
