'use client';

import { useId, useState, type ReactNode } from 'react';

export function ClarificationRow({
  kicker,
  title,
  meta,
  preview,
  thread,
  answerForm,
  openProject,
  expandLabel,
  collapseLabel
}: {
  kicker: string;
  title: string;
  meta: string;
  preview: string;
  thread: ReactNode;
  answerForm: ReactNode;
  openProject: ReactNode;
  expandLabel: string;
  collapseLabel: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <li className={`pw-clarify-row${open ? ' is-open' : ''}`}>
      <div className="pw-clarify-main">
        <div className="pw-clarify-copy">
          <p className="pw-clarify-kicker">{kicker}</p>
          <div className="pw-clarify-head">
            <strong>{title}</strong>
            {openProject}
          </div>
          <p className="pw-req-meta">{meta}</p>
          {!open && preview ? <p className="pw-req-preview">{preview}</p> : null}
        </div>
        <button
          type="button"
          className="pw-expand-toggle"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? collapseLabel : expandLabel}
        </button>
      </div>
      {open ? (
        <div id={id} className="pw-clarify-details">
          {thread}
          {answerForm}
        </div>
      ) : (
        <div className="pw-clarify-answer-compact">{answerForm}</div>
      )}
    </li>
  );
}
