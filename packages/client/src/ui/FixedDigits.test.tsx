import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FixedDigits } from './FixedDigits';

describe('FixedDigits', () => {
  it('renders one fixed cell per character, separators narrow, and reads the value once', () => {
    const { container } = render(<FixedDigits value="07:42.5" />);
    const cells = [...container.querySelectorAll('[data-cell]')];
    expect(cells.map((c) => c.textContent)).toEqual(['0', '7', ':', '4', '2', '.', '5']);
    expect(cells.map((c) => c.getAttribute('data-cell'))).toEqual([
      'digit', 'digit', 'sep', 'digit', 'digit', 'sep', 'digit',
    ]);
    expect(cells[0].parentElement).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('07:42.5')).toHaveClass('sr-only');
  });
});
