import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useFlip } from './useFlip';

function List({ order }: { order: string[] }) {
  const ref = useFlip(order);
  return (
    <ul>
      {order.map((k) => (
        <li key={k} ref={ref(k)} data-k={k}>
          {k}
        </li>
      ))}
    </ul>
  );
}

afterEach(() => vi.restoreAllMocks());

it('inverts only rows whose position changed, by a translateY transform', () => {
  // Each row's top is its index among its siblings times 50 px.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const top = Array.prototype.indexOf.call(this.parentElement?.children ?? [], this) * 50;
    return { top, bottom: top + 50, left: 0, right: 0, width: 0, height: 50, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
  });
  const { container, rerender } = render(<List order={['a', 'b', 'c']} />);
  const row = (k: string) => container.querySelector<HTMLElement>(`[data-k="${k}"]`)!;
  const keyOf = new Map(['a', 'b', 'c'].map((k) => [row(k).style, k]));
  const writes: [string, string][] = [];
  const setProperty = CSSStyleDeclaration.prototype.setProperty;
  vi.spyOn(CSSStyleDeclaration.prototype, 'setProperty').mockImplementation(function (
    this: CSSStyleDeclaration,
    prop: string,
    value: string | null,
    priority?: string,
  ) {
    if (prop === 'transform' && value) writes.push([keyOf.get(this) ?? '?', value]);
    return setProperty.call(this, prop, value, priority);
  });
  rerender(<List order={['b', 'a', 'c']} />);
  expect(writes.sort()).toEqual([
    ['a', 'translateY(-50px)'],
    ['b', 'translateY(50px)'],
  ]);
  expect(row('a').style.transform).toBe('');
});

it('measures on every commit, so a layout shift between reorders is not played back as movement (B15)', () => {
  let offset = 0;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const top = offset + Array.prototype.indexOf.call(this.parentElement?.children ?? [], this) * 50;
    return { top, bottom: top + 50, left: 0, right: 0, width: 0, height: 50, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
  });
  const { container, rerender } = render(<List order={['a', 'b', 'c']} />);
  const row = (k: string) => container.querySelector<HTMLElement>(`[data-k="${k}"]`)!;
  const keyOf = new Map(['a', 'b', 'c'].map((k) => [row(k).style, k]));
  const writes: [string, string][] = [];
  const setProperty = CSSStyleDeclaration.prototype.setProperty;
  vi.spyOn(CSSStyleDeclaration.prototype, 'setProperty').mockImplementation(function (
    this: CSSStyleDeclaration,
    prop: string,
    value: string | null,
    priority?: string,
  ) {
    if (prop === 'transform' && value) writes.push([keyOf.get(this) ?? '?', value]);
    return setProperty.call(this, prop, value, priority);
  });
  offset = 100; // the list moved down (a band appeared above it); same order
  rerender(<List order={['a', 'b', 'c']} />);
  expect(writes).toEqual([]);
  rerender(<List order={['b', 'a', 'c']} />);
  expect(writes.sort()).toEqual([
    ['a', 'translateY(-50px)'],
    ['b', 'translateY(50px)'],
  ]);
});
