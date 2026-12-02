import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';

type SharedProps = {
  id: string;
  label: string;
  hint?: string;
  optionalLabel?: string;
  required?: boolean;
  children?: ReactNode;
};

type InputProps = SharedProps & {
  as?: 'input';
  inputProps?: InputHTMLAttributes<HTMLInputElement>;
};

type TextareaProps = SharedProps & {
  as: 'textarea';
  inputProps?: TextareaHTMLAttributes<HTMLTextAreaElement>;
};

export function FormField(props: InputProps | TextareaProps) {
  const { id, label, hint, optionalLabel, required = false } = props;

  return (
    <div className="field">
      <div className="field-label-row">
        <label htmlFor={id}>{label}</label>
        {!required && optionalLabel ? <span className="field-optional">{optionalLabel}</span> : null}
      </div>
      {props.as === 'textarea' ? (
        <textarea id={id} className="field-control" required={required} {...props.inputProps} />
      ) : props.children ? (
        props.children
      ) : (
        <input id={id} className="field-control" required={required} {...props.inputProps} />
      )}
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

export function FormSection({
  kicker,
  title,
  copy,
  children
}: {
  kicker?: string;
  title: string;
  copy?: string;
  children: ReactNode;
}) {
  return (
    <section className="form-section">
      <header className="form-section-head">
        {kicker ? <p className="form-section-kicker">{kicker}</p> : null}
        <h2 className="form-section-title">{title}</h2>
        {copy ? <p className="form-section-copy">{copy}</p> : null}
      </header>
      <div className="form-section-body">{children}</div>
    </section>
  );
}
