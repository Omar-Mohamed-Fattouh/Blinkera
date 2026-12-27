'use client';

import { useRef, type FormEvent } from 'react';
import { SubmitButton } from '@/components/SubmitButton';
import { OtpCodeInput } from '@/components/OtpCodeInput';

export function EmailVerificationForm({
  action,
  resendAction,
  returnTo,
  email,
  labels
}: {
  action: (formData: FormData) => Promise<void>;
  resendAction: (formData: FormData) => Promise<void>;
  returnTo: '/register/check-email' | '/account/verify-email';
  email: string;
  labels: {
    otp: string;
    hint: string;
    verify: string;
    verifying: string;
    resend: string;
    resending: string;
  };
}) {
  const busy = useRef(false);

  function guard(event: FormEvent<HTMLFormElement>) {
    if (busy.current) {
      event.preventDefault();
      return;
    }
    busy.current = true;
  }

  async function verify(formData: FormData) {
    try {
      await action(formData);
    } finally {
      busy.current = false;
    }
  }

  async function resend(formData: FormData) {
    try {
      await resendAction(formData);
    } finally {
      busy.current = false;
    }
  }

  return (
    <>
      <form action={verify} onSubmit={guard} className="auth-form">
        <input type="hidden" name="returnTo" value={returnTo} />
        <input type="hidden" name="verificationEmail" value={email} />
        <OtpCodeInput label={labels.otp} hint={labels.hint} autoSubmit />
        <div className="auth-actions auth-actions-stack">
          <SubmitButton className="primary auth-submit" pendingLabel={labels.verifying}>
            {labels.verify}
          </SubmitButton>
        </div>
      </form>
      <form action={resend} onSubmit={guard} className="auth-form">
        <input type="hidden" name="returnTo" value={returnTo} />
        <input type="hidden" name="verificationEmail" value={email} />
        <input type="hidden" name="purpose" value="email-verification" />
        <div className="auth-actions auth-actions-stack">
          <SubmitButton className="ghost auth-submit" pendingLabel={labels.resending}>
            {labels.resend}
          </SubmitButton>
        </div>
      </form>
    </>
  );
}
