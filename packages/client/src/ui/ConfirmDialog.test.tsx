import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('renders nothing while closed', () => {
    render(<ConfirmDialog open={false} title="Xóa?" confirmLabel="Xóa" onConfirm={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('focuses cancel first, then confirms, cancels and cancels on Escape', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <ConfirmDialog
        open
        danger
        title="Xóa “Unit 3”?"
        body="Bộ câu hỏi sẽ bị xóa."
        confirmLabel="Xóa"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    const dialog = screen.getByRole('dialog', { name: 'Xóa “Unit 3”?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAccessibleDescription('Bộ câu hỏi sẽ bị xóa.');
    expect(screen.getByTestId('confirm-cancel')).toHaveFocus();
    expect(screen.getByTestId('confirm-cancel')).toHaveTextContent('Hủy');
    expect(screen.getByTestId('confirm-ok')).toHaveAttribute('data-variant', 'danger');

    await user.click(screen.getByTestId('confirm-ok'));
    expect(onConfirm).toHaveBeenCalledOnce();
    await user.click(screen.getByTestId('confirm-cancel'));
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(2);
  });
});
