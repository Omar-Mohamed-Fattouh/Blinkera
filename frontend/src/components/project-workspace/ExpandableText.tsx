'use client';

import { useId, useState } from 'react';

const DEFAULT_LIMIT = 220;

export function ExpandableText({
  text,
  limit = DEFAULT_LIMIT,
  expandLabel,
  collapseLabel,
  className
}: {
  text: string;
  limit?: number;
  expandLabel: string;
  collapseLabel: string;
  className?: string;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trimmed = text.trim();
  const needsClamp = trimmed.length > limit;

  if (!needsClamp) {
    return <p className={className}>{trimmed}</p>;
  }

  const preview = `${trimmed.slice(0, limit).trimEnd()}…`;

  return (
    <div className="pw-expand">
      <p id={id} className={className}>
        {open ? trimmed : preview}
      </p>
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
  );
}
