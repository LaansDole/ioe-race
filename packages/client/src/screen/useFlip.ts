import { useLayoutEffect, useRef } from 'react';

/**
 * FLIP reorder for keyed rows (DESIGN.md Motion: "measure, invert with a transform, play").
 * Transform only, no per-frame JavaScript: the inverted position is committed with a forced
 * reflow, then the inline transform is removed so the stylesheet transition
 * (`.flip-row { transition: transform var(--dur-state) var(--ease-out); }`) plays it back to 0.
 *
 * Rows are measured on every commit, so "before" is where the row was just now, not where it was at
 * the previous reorder: a layout shift in between (a band appearing, a resize) is not replayed.
 */
export function useFlip(order: readonly string[]): (key: string) => (el: HTMLElement | null) => void {
  const els = useRef(new Map<string, HTMLElement>());
  const tops = useRef(new Map<string, number>());
  const refs = useRef(new Map<string, (el: HTMLElement | null) => void>());
  const signature = order.join('|');
  const lastSignature = useRef(signature);

  useLayoutEffect(() => {
    const reordered = signature !== lastSignature.current;
    lastSignature.current = signature;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const next = new Map<string, number>();
    for (const [key, el] of els.current) {
      const top = el.getBoundingClientRect().top;
      next.set(key, top);
      const before = tops.current.get(key);
      if (!reordered || reduce || before === undefined || before === top) continue;
      el.style.setProperty('transition', 'none');
      el.style.setProperty('transform', `translateY(${before - top}px)`);
      void el.offsetHeight;
      el.style.removeProperty('transition');
      el.style.removeProperty('transform');
    }
    tops.current = next;
    if (reordered) for (const key of refs.current.keys()) if (!els.current.has(key)) refs.current.delete(key);
  });

  return (key) => {
    let ref = refs.current.get(key);
    if (!ref) {
      ref = (el) => {
        if (el) els.current.set(key, el);
        else els.current.delete(key);
      };
      refs.current.set(key, ref);
    }
    return ref;
  };
}
