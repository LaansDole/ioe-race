import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field } from './Field';

describe('Field', () => {
  it('labels the control and describes it with the hint and the error', () => {
    render(
      <Field label="Mật khẩu" hint="Ít nhất 6 ký tự." error="Nhập ít nhất 6 ký tự.">
        <input type="password" />
      </Field>,
    );
    const input = screen.getByLabelText('Mật khẩu');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Ít nhất 6 ký tự. Nhập ít nhất 6 ký tự.');
  });
});
