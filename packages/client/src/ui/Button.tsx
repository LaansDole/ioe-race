import type { ComponentPropsWithRef } from 'react';
import './Button.css';

export type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: 'primary' | 'secondary' | 'danger';
  onInk?: boolean;
};

export function Button({ variant = 'secondary', onInk = false, type = 'button', className, ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={className ? `btn ${className}` : 'btn'}
      data-variant={variant}
      data-on-ink={onInk ? 'true' : undefined}
      {...rest}
    />
  );
}
