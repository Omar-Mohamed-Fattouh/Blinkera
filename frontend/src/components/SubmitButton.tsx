'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

type SubmitButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  pendingLabel?: ReactNode;
  children: ReactNode;
};

/**
 * Reusable form submit button that automatically renders a spinner and disables
 * itself while its parent Next.js Server Action `<form>` is pending.
 */
export function SubmitButton({
  pendingLabel,
  disabled,
  className,
  children,
  ...rest
}: SubmitButtonProps) {
  const { pending } = useFormStatus();
  const isDisabled = Boolean(disabled) || pending;

  return (
    <button
      type="submit"
      disabled={isDisabled}
      aria-busy={pending || undefined}
      className={className ? `${className} bk-submit` : 'bk-submit'}
      {...rest}
    >
      {pending ? <span className="btn-spinner" aria-hidden="true" /> : null}
      <span>{pending && pendingLabel ? pendingLabel : children}</span>
    </button>
  );
}
