import { CAR_LIVERIES } from '@ioe-race/shared';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CarSvg, CarSymbols } from './CarSvg';

describe('CarSvg', () => {
  it('instances the view and livery symbols for the car index and shows its number', () => {
    const { container } = render(<CarSvg carIndex={8} view="top" />);
    const svg = screen.getByRole('img', { name: 'Xe số 09' });
    expect(svg).toHaveAttribute('data-body', 'vermilion');
    expect(svg).toHaveAttribute('data-livery', 'centre');
    expect(svg).toHaveAttribute('data-hollow', 'false');
    expect([...container.querySelectorAll('use')].map((u) => u.getAttribute('href'))).toEqual([
      '#car-top',
      '#livery-top-centre',
    ]);
    expect(svg).toHaveTextContent('09');
  });

  it('CarSymbols defines both views and every livery exactly once', () => {
    const { container } = render(<CarSymbols />);
    const ids = [...container.querySelectorAll('symbol')].map((s) => s.id).sort();
    const expected = [
      'car-side',
      'car-top',
      ...CAR_LIVERIES.flatMap((l) => [`livery-side-${l}`, `livery-top-${l}`]),
    ].sort();
    expect(ids).toEqual(expected);
  });
});
