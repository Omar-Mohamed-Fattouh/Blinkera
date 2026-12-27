'use client';

import { useMemo, useState, useTransition } from 'react';
import {
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ClockIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  Squares2X2Icon,
  TrashIcon,
  BanknotesIcon
} from '@heroicons/react/24/outline';
import { Link } from '@/i18n/navigation';
import { deleteDiscoverySessionAction } from '@/lib/server/discovery-actions';
import { ToastMessage } from '@/components/ToastMessage';

export interface DiscoverySessionCardItem {
  id: string;
  title: string;
  subtitle: string | null;
  stage: string;
  stageLabel: string;
  statusBucket: 'approved' | 'ready' | 'in_progress';
  completenessScore: number;
  industryLabel: string | null;
  location: string | null;
  budget: string | null;
  requirementsCount: number;
  projectId: string | null;
  updatedAtIso: string;
}

export interface DiscoverySessionListLabels {
  heading: string;
  searchPlaceholder: string;
  filterAll: string;
  filterReady: string;
  filterInProgress: string;
  filterApproved: string;
  resume: string;
  viewBrief: string;
  openProject: string;
  deleteLabel: string;
  confirmDelete: string;
  cancelDelete: string;
  requirementsUnit: string;
  completenessLabel: string;
  emptyFiltered: string;
  showMore: string;
  showLess: string;
  justNow: string;
  minutesAgo: string;
  hoursAgo: string;
  daysAgo: string;
}

function formatRelativeTime(iso: string, locale: string, labels: DiscoverySessionListLabels): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return labels.justNow;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return labels.minutesAgo.replace('{n}', String(mins));
  const hours = Math.floor(mins / 60);
  if (hours < 24) return labels.hoursAgo.replace('{n}', String(hours));
  const days = Math.floor(hours / 24);
  if (days < 7) return labels.daysAgo.replace('{n}', String(days));
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric'
  }).format(new Date(iso));
}

export function DiscoverySessionList({
  initialSessions,
  locale,
  labels
}: {
  initialSessions: DiscoverySessionCardItem[];
  locale: string;
  labels: DiscoverySessionListLabels;
}) {
  const [sessions, setSessions] = useState(initialSessions);
  const [filter, setFilter] = useState<'all' | 'ready' | 'in_progress' | 'approved'>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const counts = useMemo(() => {
    let ready = 0;
    let inProgress = 0;
    let approved = 0;
    for (const s of sessions) {
      if (s.statusBucket === 'approved') approved += 1;
      else if (s.statusBucket === 'ready') ready += 1;
      else inProgress += 1;
    }
    return { all: sessions.length, ready, inProgress, approved };
  }, [sessions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.filter((s) => {
      if (filter !== 'all' && s.statusBucket !== filter) return false;
      if (!q) return true;
      const haystack = [s.title, s.subtitle, s.industryLabel, s.location, s.budget]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [sessions, filter, query]);

  const visibleSessions = expanded ? filtered : filtered.slice(0, 6);

  function handleDelete(sessionId: string) {
    setErrorMsg(null);
    setDeletingId(sessionId);
    startTransition(async () => {
      const res = await deleteDiscoverySessionAction(sessionId);
      setDeletingId(null);
      setConfirmingId(null);
      if (res.ok) {
        setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      } else {
        setErrorMsg(res.error ?? 'Could not delete session.');
      }
    });
  }

  if (sessions.length === 0) return null;

  return (
    <section className="cd-sessions-section" aria-label={labels.heading}>
      <div className="cd-sessions-header">
        <div className="cd-sessions-title-group">
          <h2 className="cd-sessions-heading">{labels.heading}</h2>
          <span className="cd-sessions-count">{sessions.length}</span>
        </div>

        <label className="cd-sessions-search">
          <MagnifyingGlassIcon className="h-4 w-4 text-muted-soft shrink-0" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={labels.searchPlaceholder}
            aria-label={labels.searchPlaceholder}
          />
        </label>
      </div>

      <div className="cd-sessions-filters" role="tablist" aria-label="Filter discovery sessions">
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'all'}
          className={filter === 'all' ? 'cd-filter-pill is-active' : 'cd-filter-pill'}
          onClick={() => setFilter('all')}
        >
          {labels.filterAll} ({counts.all})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'ready'}
          className={filter === 'ready' ? 'cd-filter-pill is-active' : 'cd-filter-pill'}
          onClick={() => setFilter('ready')}
        >
          {labels.filterReady} ({counts.ready})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'in_progress'}
          className={filter === 'in_progress' ? 'cd-filter-pill is-active' : 'cd-filter-pill'}
          onClick={() => setFilter('in_progress')}
        >
          {labels.filterInProgress} ({counts.inProgress})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={filter === 'approved'}
          className={filter === 'approved' ? 'cd-filter-pill is-active' : 'cd-filter-pill'}
          onClick={() => setFilter('approved')}
        >
          {labels.filterApproved} ({counts.approved})
        </button>
      </div>

      {errorMsg ? <ToastMessage kind="error">{errorMsg}</ToastMessage> : null}

      {visibleSessions.length === 0 ? (
        <div className="cd-sessions-empty">{labels.emptyFiltered}</div>
      ) : (
        <div className="cd-sessions-grid">
          {visibleSessions.map((session) => {
            const pillClass =
              session.statusBucket === 'approved'
                ? 'cd-readiness-pill is-ready'
                : session.statusBucket === 'ready'
                  ? 'cd-readiness-pill is-ready'
                  : 'cd-readiness-pill is-confirm';
            const isConfirming = confirmingId === session.id;
            const isDeleting = deletingId === session.id;

            return (
              <article key={session.id} className="cd-session-card">
                <div className="cd-session-card-top">
                  <div className="cd-session-badges">
                    <span className={pillClass}>
                      {session.statusBucket === 'approved' ? (
                        <CheckCircleIcon className="me-1 h-3.5 w-3.5" aria-hidden />
                      ) : null}
                      {session.stageLabel}
                    </span>
                    {session.industryLabel ? (
                      <span className="cd-industry-chip">{session.industryLabel}</span>
                    ) : null}
                  </div>
                  <span className="cd-session-time" title={session.updatedAtIso}>
                    <ClockIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    {formatRelativeTime(session.updatedAtIso, locale, labels)}
                  </span>
                </div>

                <div className="cd-session-card-body">
                  <h3 className="cd-session-title" dir="auto">
                    <Link href={`/discover/${session.id}`} className="cd-session-title-link">
                      {session.title}
                    </Link>
                  </h3>
                  {session.subtitle ? (
                    <p className="cd-session-subtitle" dir="auto">
                      {session.subtitle}
                    </p>
                  ) : null}
                </div>

                {(session.location || session.budget || session.requirementsCount > 0) ? (
                  <div className="cd-session-facts">
                    {session.location ? (
                      <span className="cd-session-fact">
                        <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-muted-soft" aria-hidden />
                        <span dir="auto">{session.location}</span>
                      </span>
                    ) : null}
                    {session.budget ? (
                      <span className="cd-session-fact">
                        <BanknotesIcon className="h-3.5 w-3.5 shrink-0 text-muted-soft" aria-hidden />
                        <span dir="auto">{session.budget}</span>
                      </span>
                    ) : null}
                    {session.requirementsCount > 0 ? (
                      <span className="cd-session-fact">
                        <Squares2X2Icon className="h-3.5 w-3.5 shrink-0 text-muted-soft" aria-hidden />
                        <span>
                          {session.requirementsCount} {labels.requirementsUnit}
                        </span>
                      </span>
                    ) : null}
                  </div>
                ) : null}

                <div className="cd-session-progress">
                  <div className="cd-session-progress-head">
                    <span>{labels.completenessLabel}</span>
                    <strong>{session.completenessScore}%</strong>
                  </div>
                  <div className="cd-bar">
                    <div
                      className="cd-bar-fill"
                      style={{ width: `${Math.min(100, Math.max(0, session.completenessScore))}%` }}
                    />
                  </div>
                </div>

                <div className="cd-session-card-footer">
                  <div className="cd-session-primary-actions">
                    {session.projectId ? (
                      <>
                        <Link href={`/projects/${session.projectId}`} className="button primary cd-session-cta">
                          <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" aria-hidden />
                          {labels.openProject}
                        </Link>
                        <Link href={`/discover/${session.id}`} className="button ghost cd-session-cta">
                          {labels.viewBrief}
                        </Link>
                      </>
                    ) : (
                      <Link href={`/discover/${session.id}`} className="button primary cd-session-cta">
                        {labels.resume}
                      </Link>
                    )}
                  </div>

                  {!session.projectId ? (
                    isConfirming ? (
                      <div className="cd-session-confirm-delete">
                        <button
                          type="button"
                          className="cd-delete-confirm-btn"
                          disabled={isDeleting}
                          onClick={() => handleDelete(session.id)}
                        >
                          {isDeleting ? '…' : labels.confirmDelete}
                        </button>
                        <button
                          type="button"
                          className="cd-delete-cancel-btn"
                          disabled={isDeleting}
                          onClick={() => setConfirmingId(null)}
                        >
                          {labels.cancelDelete}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="cd-session-delete-btn"
                        aria-label={labels.deleteLabel}
                        title={labels.deleteLabel}
                        onClick={() => setConfirmingId(session.id)}
                      >
                        <TrashIcon className="h-4 w-4" aria-hidden />
                      </button>
                    )
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {filtered.length > 6 ? (
        <div className="cd-sessions-more-row">
          <button
            type="button"
            className="button ghost"
            onClick={() => setExpanded((prev) => !prev)}
          >
            {expanded
              ? labels.showLess
              : labels.showMore.replace('{n}', String(filtered.length))}
          </button>
        </div>
      ) : null}
    </section>
  );
}
