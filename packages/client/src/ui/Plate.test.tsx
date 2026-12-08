import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Plate } from './Plate';

describe('Plate', () => {
  it('shows the two-digit number and the full nickname with the car identity', () => {
    render(<Plate carIndex={6} nickname="Nguyễn Thị Ánh Tuyết" />);
    const plate = screen.getByText('07').closest('.plate')!;
    expect(plate).toHaveAttribute('data-number', '07');
    expect(plate).toHaveAttribute('data-body', 'pink');
    expect(plate).toHaveAttribute('data-livery', 'solid');
    expect(plate).toHaveAttribute('data-size', 'md');
    expect(plate).toHaveAttribute('data-connected', 'true');
    expect(screen.getByText('Nguyễn Thị Ánh Tuyết')).toHaveAttribute('title', 'Nguyễn Thị Ánh Tuyết');
  });

  it('marks offline and finished with text and a glyph, not colour alone', () => {
    render(<Plate carIndex={0} nickname="Minh" connected={false} finished />);
    const plate = screen.getByText('01').closest('.plate')!;
    expect(plate).toHaveAttribute('data-connected', 'false');
    expect(plate).toHaveAttribute('data-finished', 'true');
    expect(screen.getByText('Mất kết nối')).toHaveClass('sr-only');
    expect(screen.getByRole('img', { name: 'Đã về đích' })).toBeInTheDocument();
  });
});
