import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button';

describe('Button', () => {
  it('is a native button of type button that forwards props and defaults to secondary', async () => {
    const onClick = vi.fn();
    render(
      <Button data-testid="b" onClick={onClick}>
        Lưu
      </Button>,
    );
    const b = screen.getByTestId('b');
    expect(b.tagName).toBe('BUTTON');
    expect(b).toHaveAttribute('type', 'button');
    expect(b).toHaveAttribute('data-variant', 'secondary');
    expect(b).not.toHaveAttribute('data-on-ink');
    await userEvent.setup().click(b);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('marks the primary-on-ink and danger variants and keeps an explicit type', () => {
    render(
      <>
        <Button variant="primary" onInk>
          A
        </Button>
        <Button variant="danger" type="submit">
          B
        </Button>
      </>,
    );
    expect(screen.getByRole('button', { name: 'A' })).toHaveAttribute('data-variant', 'primary');
    expect(screen.getByRole('button', { name: 'A' })).toHaveAttribute('data-on-ink', 'true');
    expect(screen.getByRole('button', { name: 'B' })).toHaveAttribute('data-variant', 'danger');
    expect(screen.getByRole('button', { name: 'B' })).toHaveAttribute('type', 'submit');
  });
});
