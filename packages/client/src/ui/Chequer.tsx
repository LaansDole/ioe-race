import { useId } from 'react';

/** The finish chequer: ink squares on paper, an SVG pattern (flat fills, no gradient). Size it with CSS. */
export function Chequer({ className, square = 12 }: { className?: string; square?: number }) {
  const id = useId();
  return (
    <svg className={className} aria-hidden="true" style={{ color: 'var(--ink)', background: 'var(--paper)' }}>
      <pattern id={id} width={square * 2} height={square * 2} patternUnits="userSpaceOnUse">
        <rect width={square} height={square} fill="currentColor" />
        <rect x={square} y={square} width={square} height={square} fill="currentColor" />
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/** Boom-gate furniture seen from above: gate-red and paper bands down a vertical bar. Size it with CSS. */
export function GateBands({ className, band = 10 }: { className?: string; band?: number }) {
  const id = useId();
  return (
    <svg className={className} aria-hidden="true" style={{ color: 'var(--gate-red)', background: 'var(--paper)' }}>
      <pattern id={id} width={band * 2} height={band * 2} patternUnits="userSpaceOnUse">
        <rect width={band * 2} height={band} fill="currentColor" />
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
