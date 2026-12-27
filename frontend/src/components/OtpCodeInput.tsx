'use client';

import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { useFormStatus } from 'react-dom';

const LENGTH = 6;

type OtpCodeInputProps = {
  label: string;
  hint?: string;
  name?: string;
  required?: boolean;
  autoSubmit?: boolean;
};

function onlyDigits(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/\D/g, '')
    .slice(0, LENGTH);
}

export function OtpCodeInput({
  label,
  hint,
  name = 'otp',
  required = true,
  autoSubmit = false
}: OtpCodeInputProps) {
  const baseId = useId();
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length: LENGTH }, () => ''));
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const hiddenRef = useRef<HTMLInputElement | null>(null);
  const submittedRef = useRef<string | null>(null);
  const { pending } = useFormStatus();

  const code = digits.join('');
  const complete = digits.every((digit) => digit !== '');

  useEffect(() => {
    if (!autoSubmit) return;
    if (!complete) {
      submittedRef.current = null;
      return;
    }
    if (pending || submittedRef.current === code) return;
    const form = hiddenRef.current?.form;
    if (form) {
      submittedRef.current = code;
      form.requestSubmit();
    }
  }, [autoSubmit, code, complete, pending]);

  function focusAt(index: number) {
    const el = refs.current[index];
    if (el) {
      el.focus();
      el.select();
    }
  }

  function applyDigits(next: string[], startIndex = 0) {
    setDigits(next);
    const firstEmpty = next.findIndex((d) => !d);
    if (firstEmpty === -1) {
      focusAt(LENGTH - 1);
      return;
    }
    focusAt(Math.max(startIndex, firstEmpty));
  }

  function handleChange(index: number, raw: string) {
    let cleaned = onlyDigits(raw);
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    // Replacing a single occupied box should not shift the following digits.
    if (autoSubmit && digits[index] && cleaned.length === 2) {
      if (cleaned[0] === digits[index]) cleaned = cleaned[1]!;
      else if (cleaned[1] === digits[index]) cleaned = cleaned[0]!;
    }

    if (cleaned.length > 1) {
      const start = cleaned.length === LENGTH ? 0 : index;
      const next = [...digits];
      for (let i = 0; i < cleaned.length && start + i < LENGTH; i += 1) {
        next[start + i] = cleaned[i]!;
      }
      applyDigits(next, start + cleaned.length - 1);
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    if (index < LENGTH - 1) {
      focusAt(index + 1);
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      const next = [...digits];
      next[index - 1] = '';
      setDigits(next);
      focusAt(index - 1);
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusAt(index - 1);
    }
    if (event.key === 'ArrowRight' && index < LENGTH - 1) {
      event.preventDefault();
      focusAt(index + 1);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = onlyDigits(event.clipboardData.getData('text'));
    if (!pasted) {
      return;
    }
    const next = Array.from({ length: LENGTH }, (_, i) => pasted[i] ?? '');
    applyDigits(next, pasted.length - 1);
  }

  return (
    <div className="field otp-field">
      <label htmlFor={`${baseId}-0`}>{label}</label>
      <input ref={hiddenRef} type="hidden" name={name} value={code} required={required} pattern="\d{6}" />
      <div className="otp-boxes" role="group" aria-label={label} dir={autoSubmit ? 'ltr' : undefined}>
        {digits.map((digit, index) => (
          <input
            key={index}
            id={`${baseId}-${index}`}
            ref={(el) => {
              refs.current[index] = el;
            }}
            className="otp-box"
            type="text"
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            autoFocus={autoSubmit && index === 0}
            readOnly={autoSubmit && pending}
            maxLength={autoSubmit ? LENGTH : 1}
            value={digit}
            aria-label={`${label} ${index + 1}`}
            // Browser extensions (form fillers) inject attrs like fdprocessedid before hydrate.
            suppressHydrationWarning
            onChange={(event) => handleChange(index, event.target.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={handlePaste}
            onFocus={(event) => event.target.select()}
          />
        ))}
      </div>
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}
