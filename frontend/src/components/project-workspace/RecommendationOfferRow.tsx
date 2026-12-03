'use client';

import { useId, useState, type ReactNode } from 'react';

export function RecommendationOfferRow({
  providerName,
  meta,
  bestLabel,
  preview,
  details,
  feedback,
  expandLabel,
  collapseLabel
}: {
  providerName: string;
  meta: string;
  bestLabel?: string;
  preview: string;
  details: ReactNode;
  feedback: ReactNode;
  expandLabel: string;
  collapseLabel: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <li className={`pw-offer-row${bestLabel ? ' is-best' : ''}`}>
      <div className="pw-offer-main">
        <div className="pw-offer-copy">
          <div className="pw-offer-head">
            <strong>{providerName}</strong>
            {bestLabel ? <span className="ops-status-pill is-ok">{bestLabel}</span> : null}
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
        <div id={id} className="pw-offer-details">
          {details}
          {feedback}
        </div>
      ) : (
        <div className="pw-offer-feedback">{feedback}</div>
      )}
    </li>
  );
}
