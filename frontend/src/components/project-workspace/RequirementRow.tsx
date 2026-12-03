'use client';

import { useId, useState, type ReactNode } from 'react';
import { TagIcon } from '@heroicons/react/24/outline';

export function RequirementRow({
  title,
  meta,
  statusPill,
  preview,
  details,
  expandLabel,
  collapseLabel,
  footer
}: {
  title: string;
  meta: string;
  statusPill?: ReactNode;
  preview: string;
  details: ReactNode;
  expandLabel: string;
  collapseLabel: string;
  footer?: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const hasDetails = Boolean(details);

  return (
    <li className="pw-req-row">
      <div className="pw-req-rail" aria-hidden>
        <span className="pw-req-icon">
          <TagIcon />
        </span>
      </div>
      <div className="pw-req-body">
        <div className="pw-req-main">
          <div className="pw-req-copy">
            <div className="pw-req-head">
              <strong>{title}</strong>
              {statusPill}
            </div>
            {meta ? <p className="pw-req-meta">{meta}</p> : null}
            {!open && preview ? <p className="pw-req-preview">{preview}</p> : null}
          </div>
          {hasDetails ? (
            <button
              type="button"
              className="pw-expand-toggle"
              aria-expanded={open}
              aria-controls={id}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? collapseLabel : expandLabel}
            </button>
          ) : null}
        </div>
        {open ? (
          <div id={id} className="pw-req-details">
            {details}
          </div>
        ) : null}
        {footer}
      </div>
    </li>
  );
}
