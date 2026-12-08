import './FixedDigits.css';

/** The Fixed Digit Rule: one fixed-width cell per character so clocks never jitter. */
export function FixedDigits({ value, className }: { value: string; className?: string }) {
  return (
    <span className={className ? `fixed-digits ${className}` : 'fixed-digits'}>
      <span className="sr-only">{value}</span>
      <span aria-hidden="true">
        {[...value].map((ch, i) => (
          <span key={i} data-cell={ch === ':' || ch === '.' ? 'sep' : 'digit'}>
            {ch}
          </span>
        ))}
      </span>
    </span>
  );
}
