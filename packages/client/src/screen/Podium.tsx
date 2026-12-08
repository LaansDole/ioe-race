import { useTranslation } from 'react-i18next';
import { carIdentity } from '@ioe-race/shared';
import type { PodiumEntry } from '../race/watchStore';
import { CarSvg } from '../ui/CarSvg';
import { Chequer } from '../ui/Chequer';

/** Display order on the podium: second, first, third. */
const STEP_ORDER = [2, 1, 3];

export function Podium({ entries }: { entries: PodiumEntry[] }) {
  const { t } = useTranslation();
  const steps = STEP_ORDER.flatMap((rank) => entries.filter((e) => e.rank === rank));
  return (
    <section className="podium" data-testid="screen-podium">
      <h1 className="podium-title t-display">{t('screen.podium')}</h1>
      <div className="podium-steps">
        {steps.map((e) => (
          <div
            key={e.rank}
            className="podium-step"
            data-testid={`screen-podium-${e.rank}`}
            data-rank={e.rank}
            data-number={carIdentity(e.carIndex).number}
          >
            <CarSvg carIndex={e.carIndex} view="side" />
            <div className="podium-block">
              <span className="podium-rank t-numeral">{e.rank}</span>
              <span className="podium-name">{e.nickname}</span>
            </div>
          </div>
        ))}
      </div>
      <Chequer className="podium-chequer" square={16} />
    </section>
  );
}
