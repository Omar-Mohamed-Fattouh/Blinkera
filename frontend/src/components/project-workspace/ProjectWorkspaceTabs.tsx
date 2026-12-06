'use client';

import { useMemo, useState, type ReactNode } from 'react';

export type ProjectWorkspaceTabId =
  | 'overview'
  | 'requirements'
  | 'analysis'
  | 'review'
  | 'documents';

export type ProjectWorkspaceTab = {
  id: ProjectWorkspaceTabId;
  label: string;
  badge?: number;
  icon?: ReactNode;
  panel: ReactNode;
};

export function ProjectWorkspaceTabs({
  tabs,
  initialTab,
  ariaLabel
}: {
  tabs: ProjectWorkspaceTab[];
  initialTab: ProjectWorkspaceTabId;
  ariaLabel: string;
}) {
  const available = useMemo(() => tabs.filter((tab) => tab.panel != null), [tabs]);
  const fallback = available[0]?.id ?? 'overview';
  const [active, setActive] = useState<ProjectWorkspaceTabId>(
    available.some((tab) => tab.id === initialTab) ? initialTab : fallback
  );
  const current = available.find((tab) => tab.id === active) ?? available[0];

  if (!current) {
    return null;
  }

  return (
    <div className="pw-tabs">
      <div className="pw-tablist" role="tablist" aria-label={ariaLabel}>
        {available.map((tab) => {
          const selected = tab.id === current.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`pw-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`pw-panel-${tab.id}`}
              className={`pw-tab${selected ? ' is-active' : ''}`}
              onClick={() => setActive(tab.id)}
            >
              {tab.icon ? <span className="pw-tab-icon" aria-hidden>{tab.icon}</span> : null}
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 ? (
                <span className="pw-tab-badge">{tab.badge}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`pw-panel-${current.id}`}
        aria-labelledby={`pw-tab-${current.id}`}
        className="pw-tabpanel"
      >
        {current.panel}
      </div>
    </div>
  );
}
