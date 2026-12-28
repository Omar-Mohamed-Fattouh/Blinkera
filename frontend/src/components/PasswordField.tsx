'use client';

import { useId, useState, type ReactNode } from 'react';
import { useLocale, useTranslations } from 'next-intl';

type PasswordFieldProps = {
  id?: string;
  name: string;
  label: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  hint?: string;
  placeholder?: string;
  defaultValue?: string;
  labelAction?: ReactNode;
  textToggle?: boolean;
  meter?: boolean;
};

export function PasswordField({
  id,
  name,
  label,
  autoComplete = 'current-password',
  required = true,
  minLength,
  maxLength = 128,
  hint,
  placeholder,
  defaultValue,
  labelAction,
  textToggle = false,
  meter = false
}: PasswordFieldProps) {
  const t = useTranslations('Auth');
  const ar = useLocale() === 'ar';
  const [length, setLength] = useState(defaultValue?.length ?? 0);
  const minimum = minLength ?? 12;
  const remaining = Math.max(0, minimum - length);
  const filled = Math.min(4, Math.floor((length / minimum) * 4));
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const [visible, setVisible] = useState(false);

  return (
    <div className="field password-field">
      <div className="field-label-row">
        <label htmlFor={fieldId}>{label}</label>
        {labelAction}
      </div>
      <div className="password-input-wrap">
        <input
          id={fieldId}
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          maxLength={maxLength}
          placeholder={placeholder}
          defaultValue={defaultValue}
          className="password-input field-control"
          onChange={meter ? (event) => setLength(event.target.value.length) : undefined}
          aria-describedby={meter ? `${fieldId}-meter` : undefined}
        />
        <button
          type="button"
          className={textToggle ? 'password-toggle is-text' : 'password-toggle'}
          onClick={() => setVisible((value) => !value)}
          aria-label={visible ? t('hidePassword') : t('showPassword')}
          aria-pressed={visible}
        >
          {textToggle
            ? visible ? (ar ? 'إخفاء' : 'Hide') : (ar ? 'إظهار' : 'Show')
            : visible ? <EyeOffIcon /> : <EyeIcon />}
        </button>
      </div>
      {meter ? (
        <div className="password-meter" id={`${fieldId}-meter`}>
          <span className="password-meter-bars" aria-hidden="true">
            {[0, 1, 2, 3].map((index) => <i key={index} className={index < filled ? 'is-on' : undefined} />)}
          </span>
          <span>
            {remaining > 0
              ? (ar ? `باقي ${remaining} حرف` : `${remaining} more character${remaining === 1 ? '' : 's'}`)
              : (ar ? 'الطول مناسب' : 'Length looks good')}
          </span>
        </div>
      ) : null}
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

function EyeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.75" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M3 3.75 20.25 21"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M9.4 9.55A3 3 0 0 0 12 15a3 3 0 0 0 2.55-1.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M6.2 6.55C4.1 7.85 2.5 10 2.5 12s3.5 6.5 9.5 6.5c1.7 0 3.2-.35 4.5-.95M10.2 5.7c.58-.12 1.18-.2 1.8-.2 6 0 9.5 6.5 9.5 6.5a16.4 16.4 0 0 1-2.45 2.85"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
