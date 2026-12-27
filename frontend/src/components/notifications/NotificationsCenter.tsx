'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArchiveBoxIcon,
  ArrowUpRightIcon,
  BanknotesIcon,
  BellAlertIcon,
  BellIcon,
  BookmarkIcon,
  BriefcaseIcon,
  CheckBadgeIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  Cog6ToothIcon,
  DocumentCheckIcon,
  EnvelopeOpenIcon,
  ExclamationTriangleIcon,
  InboxIcon,
  LifebuoyIcon,
  MagnifyingGlassIcon,
  MoonIcon,
  SparklesIcon,
  SpeakerWaveIcon,
  TrashIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import { BookmarkIcon as BookmarkSolid } from '@heroicons/react/24/solid';
import type {
  NotificationCategoryKey,
  NotificationPreferencesMatrix
} from '@blinkera/database/notification-preferences';
import type {
  NotificationMetadata,
  NotificationPriority,
  NotificationView,
  NotificationViewCounts
} from '@blinkera/database/notifications';
import { useRouter } from '@/i18n/navigation';
import { useTranslations } from 'next-intl';
import { localizeNotification } from '@/lib/i18n/notification-arabic';
import { ToastMessage } from '@/components/ToastMessage';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';

export type SerializedNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string;
  priority: NotificationPriority;
  actorName: string | null;
  actorAvatarUrl: string | null;
  readAt: string | null;
  archivedAt: string | null;
  snoozedUntil: string | null;
  pinnedAt: string | null;
  groupKey: string | null;
  metadata: NotificationMetadata | null;
  createdAt: string;
};

type CategoryFilter = 'all' | 'deals' | 'payments' | 'support';
type PriorityFilter = 'all' | 'urgent' | 'high';

type PrefsPayload = {
  matrix: NotificationPreferencesMatrix;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  soundEnabled: boolean;
  browserPushEnabled: boolean;
};

function categorizeKind(kind: string): Exclude<CategoryFilter, 'all'> {
  if (
    kind === 'payment_updated' ||
    kind === 'payout_updated' ||
    kind === 'transaction_updated'
  ) {
    return 'payments';
  }
  if (
    kind === 'support_ticket_created' ||
    kind === 'support_ticket_assigned' ||
    kind === 'support_ticket_updated' ||
    kind === 'dispute_updated'
  ) {
    return 'support';
  }
  return 'deals';
}

function kindMeta(kind: string, isAr: boolean): {
  Icon: typeof BellIcon;
  badgeBg: string;
  badgeText: string;
  pillLabel: string;
  pillStyle: string;
} {
  switch (kind) {
    case 'payment_updated':
    case 'payout_updated':
    case 'transaction_updated':
      return {
        Icon: BanknotesIcon,
        badgeBg: 'bg-emerald-50 border-emerald-200/80',
        badgeText: 'text-emerald-700',
        pillLabel: isAr ? 'المدفوعات' : 'Payments',
        pillStyle: 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
      };
    case 'proposal_submitted':
    case 'proposal_shortlisted':
    case 'proposal_withdrawn':
      return {
        Icon: DocumentCheckIcon,
        badgeBg: 'bg-teal-50 border-teal-200/80',
        badgeText: 'text-teal-700',
        pillLabel: isAr ? 'العروض' : 'Proposals',
        pillStyle: 'bg-teal-50 text-teal-700 border-teal-200/80'
      };
    case 'opportunity_matched':
    case 'opportunity_published':
      return {
        Icon: SparklesIcon,
        badgeBg: 'bg-[#e8f5ee] border-[#c4e6d2]',
        badgeText: 'text-[#18442e]',
        pillLabel: isAr ? 'الفرص' : 'Opportunities',
        pillStyle: 'bg-[#e8f5ee] text-[#18442e] border-[#c4e6d2]'
      };
    case 'negotiation_message':
    case 'negotiation_closed':
    case 'requirement_clarification':
      return {
        Icon: BriefcaseIcon,
        badgeBg: 'bg-indigo-50 border-indigo-200/80',
        badgeText: 'text-indigo-700',
        pillLabel: isAr ? 'الصفقات' : 'Deals',
        pillStyle: 'bg-indigo-50 text-indigo-700 border-indigo-200/80'
      };
    case 'chat_unlocked':
      return {
        Icon: CheckBadgeIcon,
        badgeBg: 'bg-emerald-50 border-emerald-200/80',
        badgeText: 'text-emerald-700',
        pillLabel: isAr ? 'التواصل' : 'Access',
        pillStyle: 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
      };
    case 'dispute_updated':
      return {
        Icon: ExclamationTriangleIcon,
        badgeBg: 'bg-rose-50 border-rose-200/80',
        badgeText: 'text-rose-700',
        pillLabel: isAr ? 'النزاعات' : 'Dispute',
        pillStyle: 'bg-rose-50 text-rose-700 border-rose-200/80'
      };
    case 'support_ticket_created':
    case 'support_ticket_assigned':
    case 'support_ticket_updated':
      return {
        Icon: LifebuoyIcon,
        badgeBg: 'bg-sky-50 border-sky-200/80',
        badgeText: 'text-sky-700',
        pillLabel: isAr ? 'الدعم' : 'Support',
        pillStyle: 'bg-sky-50 text-sky-700 border-sky-200/80'
      };
    default:
      return {
        Icon: BellIcon,
        badgeBg: 'bg-slate-100 border-slate-200/80',
        badgeText: 'text-slate-600',
        pillLabel: isAr ? 'تحديث' : 'Update',
        pillStyle: 'bg-slate-100 text-slate-600 border-slate-200/80'
      };
  }
}

function formatRelativeTime(iso: string, locale: string): string {
  const date = new Date(iso);
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  const isAr = locale === 'ar';
  if (diffSec < 60) return isAr ? 'الآن' : 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isAr ? `منذ ${diffMin} د` : `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return isAr ? `منذ ${diffHours} س` : `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) {
    const time = date.toLocaleTimeString(isAr ? 'ar-EG' : 'en-US', {
      hour: 'numeric',
      minute: '2-digit'
    });
    return isAr ? `أمس · ${time}` : `Yesterday · ${time}`;
  }
  if (diffDays < 7) return isAr ? `منذ ${diffDays} أيام` : `${diffDays}d ago`;
  return date.toLocaleDateString(isAr ? 'ar-EG' : 'en-US', { month: 'short', day: 'numeric' });
}

function timeBucket(iso: string): 'today' | 'yesterday' | 'week' | 'earlier' {
  const d = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfYesterday = startOfToday - 86_400_000;
  const startOfWeek = startOfToday - 6 * 86_400_000;
  const ts = d.getTime();
  if (ts >= startOfToday) return 'today';
  if (ts >= startOfYesterday) return 'yesterday';
  if (ts >= startOfWeek) return 'week';
  return 'earlier';
}

export function NotificationsCenter({
  initialRows,
  initialCounts,
  locale,
  unavailable
}: {
  initialRows: SerializedNotification[];
  initialCounts: NotificationViewCounts;
  locale: string;
  unavailable?: boolean;
}) {
  const router = useRouter();
  const isAr = locale === 'ar';
  const notificationText = useTranslations('Notifications');

  const [view, setView] = useState<NotificationView>('inbox');
  const [rows, setRows] = useState<SerializedNotification[]>(initialRows);
  const [counts, setCounts] = useState<NotificationViewCounts>(initialCounts);
  const [loadingView, setLoadingView] = useState(false);

  const [category, setCategory] = useState<CategoryFilter>('all');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('all');
  const [search, setSearch] = useState('');

  // Bulk selection & keyboard navigation
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [focusIndex, setFocusIndex] = useState<number>(-1);
  const [openSnoozeId, setOpenSnoozeId] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Delivery Preferences Slide-over Drawer
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefs, setPrefs] = useState<PrefsPayload | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSavedNotice, setPrefsSavedNotice] = useState(false);

  const fetchView = useCallback(async (targetView: NotificationView) => {
    setLoadingView(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/notifications?view=${targetView}&limit=100`, {
        cache: 'no-store'
      });
      if (!res.ok) throw new Error('Failed');
      const data = (await res.json()) as {
        rows: SerializedNotification[];
        counts: NotificationViewCounts;
      };
      setRows(data.rows.map((row) => ({ ...row, ...localizeNotification(notificationText, locale, row) })));
      setCounts(data.counts);
      setSelectedIds(new Set());
      setFocusIndex(-1);
    } catch {
      setErrorBanner(isAr ? 'تعذر تحديث قائمة الإشعارات.' : 'Could not refresh notifications.');
    } finally {
      setLoadingView(false);
    }
  }, [isAr, locale, notificationText]);

  function switchView(next: NotificationView) {
    setView(next);
    void fetchView(next);
  }

  // Real-time SSE sync on /notifications
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/realtime/stream');
      es.addEventListener('realtime', (evt) => {
        try {
          const data = JSON.parse((evt as MessageEvent<string>).data) as { type: string };
          if (data.type === 'notification:created' || data.type === 'notification:updated') {
            void fetchView(view);
          }
        } catch {
          // ignore
        }
      });
    } catch {
      // ignore
    }
    return () => es?.close();
  }, [fetchView, view]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((row) => {
      if (category !== 'all' && categorizeKind(row.kind) !== category) return false;
      if (priorityFilter !== 'all' && row.priority !== priorityFilter) return false;
      if (q) {
        const hay = `${row.title} ${row.body} ${row.actorName ?? ''} ${row.metadata?.projectTitle ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, category, priorityFilter, search]);

  const grouped = useMemo(() => {
    const buckets: Record<'today' | 'yesterday' | 'week' | 'earlier', SerializedNotification[]> = {
      today: [],
      yesterday: [],
      week: [],
      earlier: []
    };
    for (const row of filteredRows) {
      buckets[timeBucket(row.createdAt)].push(row);
    }
    const order: Array<{ key: 'today' | 'yesterday' | 'week' | 'earlier'; label: string }> = [
      { key: 'today', label: isAr ? 'اليوم' : 'Today' },
      { key: 'yesterday', label: isAr ? 'أمس' : 'Yesterday' },
      { key: 'week', label: isAr ? 'هذا الأسبوع' : 'This week' },
      { key: 'earlier', label: isAr ? 'سابقاً' : 'Earlier' }
    ];
    return order
      .map((entry) => ({ ...entry, items: buckets[entry.key] }))
      .filter((entry) => entry.items.length > 0);
  }, [filteredRows, isAr]);

  const flatVisible = useMemo(() => grouped.flatMap((g) => g.items), [grouped]);

  const runAction = useCallback(
    async (payload: Record<string, unknown>) => {
      setOpenSnoozeId(null);
      const res = await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        await fetchView(view);
        router.refresh();
      } else {
        setErrorBanner(isAr ? 'تعذر تنفيذ الإجراء.' : 'Action failed. Please retry.');
      }
    },
    [fetchView, isAr, router, view]
  );

  const openNotification = useCallback(
    (row: SerializedNotification) => {
      if (!row.readAt) {
        void fetch('/api/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'mark_read', notificationId: row.id }),
          keepalive: true
        });
      }
      router.push(row.href);
    },
    [router]
  );

  // Keyboard shortcuts (Linear / Superhuman style: J/K/Enter/M/E/S/?)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (flatVisible.length === 0) return;

      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusIndex((i) => Math.min(flatVisible.length - 1, i + 1));
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusIndex((i) => Math.max(0, i - 1));
      } else if (focusIndex >= 0 && focusIndex < flatVisible.length) {
        const focused = flatVisible[focusIndex]!;
        if (e.key === 'Enter') {
          e.preventDefault();
          openNotification(focused);
        } else if (e.key === 'm') {
          e.preventDefault();
          void runAction({
            action: focused.readAt ? 'mark_unread' : 'mark_read',
            notificationId: focused.id
          });
        } else if (e.key === 'e') {
          e.preventDefault();
          void runAction({
            action: focused.archivedAt ? 'unarchive' : 'archive',
            notificationId: focused.id
          });
        } else if (e.key === 's') {
          e.preventDefault();
          void runAction({
            action: focused.pinnedAt ? 'unpin' : 'pin',
            notificationId: focused.id
          });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flatVisible, focusIndex, openNotification, runAction]);

  // Load Preferences Drawer
  async function openPrefsDrawer() {
    setPrefsOpen(true);
    setPrefsSavedNotice(false);
    try {
      const res = await fetch('/api/notifications/preferences', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { preferences: PrefsPayload };
        setPrefs(data.preferences);
      }
    } catch {
      // ignore
    }
  }

  async function savePreferences(next: PrefsPayload) {
    setPrefs(next);
    setSavingPrefs(true);
    setPrefsSavedNotice(false);
    try {
      const res = await fetch('/api/notifications/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next)
      });
      if (res.ok) {
        setPrefsSavedNotice(true);
        setTimeout(() => setPrefsSavedNotice(false), 2000);
      }
    } finally {
      setSavingPrefs(false);
    }
  }

  async function toggleBrowserPush() {
    if (!prefs) return;
    if (!prefs.browserPushEnabled && typeof window !== 'undefined' && 'Notification' in window) {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return;
    }
    await savePreferences({ ...prefs, browserPushEnabled: !prefs.browserPushEnabled });
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === flatVisible.length && flatVisible.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(flatVisible.map((r) => r.id)));
    }
  }

  async function runBulk(
    bulkAction: 'mark_read' | 'mark_unread' | 'archive' | 'unarchive' | 'pin' | 'unpin' | 'delete'
  ) {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    await runAction({ action: 'bulk', bulkAction, notificationIds: ids });
  }

  const allSelected = flatVisible.length > 0 && selectedIds.size === flatVisible.length;

  return (
    <div className="notifications-center space-y-4" dir={isAr ? 'rtl' : 'ltr'}>
      {unavailable || errorBanner ? (
        <ToastMessage
          kind="error"
          message={errorBanner ??
            (isAr
              ? 'تعذر تحميل الإشعارات حالياً. حاول مرة أخرى.'
              : 'Notifications are temporarily unavailable. Please refresh.')}
        />
      ) : null}

      {/* Top Navigation & Controls Card */}
      <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs overflow-hidden">
        {/* Primary Views Bar */}
        <div className="notifications-toolbar flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-100">
          <div className="notifications-tabs flex items-center gap-1 overflow-x-auto">
            {(
              [
                { key: 'inbox', label: isAr ? 'الوارد' : 'Inbox', count: counts.inbox, Icon: InboxIcon },
                { key: 'unread', label: isAr ? 'غير مقروء' : 'Unread', count: counts.unread, Icon: BellAlertIcon },
                { key: 'saved', label: isAr ? 'المحفوظة' : 'Saved', count: counts.saved, Icon: BookmarkIcon },
                { key: 'snoozed', label: isAr ? 'المؤجلة' : 'Snoozed', count: counts.snoozed, Icon: ClockIcon },
                { key: 'archived', label: isAr ? 'الأرشيف' : 'Archived', count: counts.archived, Icon: ArchiveBoxIcon }
              ] as const
            ).map((tab) => {
              const active = view === tab.key;
              const Icon = tab.Icon;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => switchView(tab.key)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[13px] font-semibold transition shrink-0 ${
                    active
                      ? 'bg-[#18442e] text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : tab.key === 'unread' && tab.count > 0
                          ? 'bg-[#e8f5ee] text-[#18442e]'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {counts.unread > 0 ? (
              <button
                type="button"
                onClick={() => runAction({ action: 'mark_all_read' })}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#e8f5ee] text-[#18442e] text-[12.5px] font-semibold hover:bg-[#d8efe2] transition"
              >
                <CheckIcon className="h-4 w-4" />
                <span>{isAr ? 'تعليم الكل كمقروء' : 'Mark all read'}</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setShowShortcuts((v) => !v)}
              title={isAr ? 'اختصارات لوحة المفاتيح (?)' : 'Keyboard shortcuts (?)'}
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition"
            >
              ?
            </button>

            <button
              type="button"
              onClick={openPrefsDrawer}
              title={isAr ? 'إعدادات الإشعارات' : 'Delivery preferences'}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-white text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              <Cog6ToothIcon className="h-4 w-4" />
              <span className="hidden sm:inline">{isAr ? 'التفضيلات' : 'Preferences'}</span>
            </button>
          </div>
        </div>

        {/* Secondary Filter & Search Toolbar */}
        <div className="notifications-filters flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 bg-slate-50/50">
          <div className="notifications-filter-list flex flex-wrap items-center gap-1.5">
            {/* Select all checkbox */}
            <label className="inline-flex items-center gap-1.5 me-2 cursor-pointer text-xs font-medium text-slate-500">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded border-slate-300 accent-[#18442e]"
              />
              <span className="hidden sm:inline">{isAr ? 'تحديد الكل' : 'Select'}</span>
            </label>

            {(
              [
                { key: 'all', label: isAr ? 'كل التصنيفات' : 'All topics' },
                { key: 'deals', label: isAr ? 'المشاريع والعروض' : 'Projects & Deals' },
                { key: 'payments', label: isAr ? 'المدفوعات' : 'Payments' },
                { key: 'support', label: isAr ? 'الدعم والنزاعات' : 'Support' }
              ] as const
            ).map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={() => setCategory(chip.key)}
                className={`px-2.5 py-1 rounded-full text-[12px] font-medium border transition ${
                  category === chip.key
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {chip.label}
              </button>
            ))}

            <span className="h-4 w-px bg-slate-200 mx-1 hidden sm:inline-block" />

            {(
              [
                { key: 'all', label: isAr ? 'كل الأولويات' : 'Any priority' },
                { key: 'urgent', label: isAr ? 'عاجل' : 'Urgent' },
                { key: 'high', label: isAr ? 'مهم' : 'High' }
              ] as const
            ).map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => setPriorityFilter(p.key)}
                className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition ${
                  priorityFilter === p.key
                    ? p.key === 'urgent'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : p.key === 'high'
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-slate-800 text-white border-slate-800'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Search box */}
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 h-8.5 w-full sm:w-60 focus-within:border-[#18442e]/50 transition">
            <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAr ? 'ابحث في الإشعارات...' : 'Search notifications...'}
              style={{ border: 0, background: 'transparent', padding: 0, margin: 0, boxShadow: 'none', outline: 'none' }}
              className="flex-1 min-w-0 text-[12.5px] text-slate-800 placeholder:text-slate-400"
            />
            {search ? (
              <button type="button" onClick={() => setSearch('')} className="text-slate-400">
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Keyboard Shortcuts Bar */}
      {showShortcuts ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-900 px-4 py-2.5 text-xs text-slate-200">
          <div className="flex flex-wrap items-center gap-3">
            <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono">J</kbd> / <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono">K</kbd> {isAr ? 'التنقل' : 'Navigate'}</span>
            <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono">Enter</kbd> {isAr ? 'فتح' : 'Open'}</span>
            <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono">M</kbd> {isAr ? 'مقروء/غير مقروء' : 'Read/Unread'}</span>
            <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono">S</kbd> {isAr ? 'حفظ' : 'Pin/Save'}</span>
            <span><kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono">E</kbd> {isAr ? 'أرشفة' : 'Archive'}</span>
          </div>
          <button type="button" onClick={() => setShowShortcuts(false)} className="text-slate-400 hover:text-white">
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {/* Floating Bulk Selection Bar */}
      {selectedIds.size > 0 ? (
        <div className="sticky top-2 z-30 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#18442e] px-4 py-2.5 text-white shadow-xl">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span>
              {isAr ? `تم تحديد ${selectedIds.size}` : `${selectedIds.size} selected`}
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-xs text-emerald-200 hover:text-white underline"
            >
              {isAr ? 'إلغاء' : 'Clear'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => runBulk('mark_read')}
              className="rounded-lg bg-white/15 px-2.5 py-1.5 hover:bg-white/25 transition"
            >
              {isAr ? 'تعليم كمقروء' : 'Mark read'}
            </button>
            <button
              type="button"
              onClick={() => runBulk('mark_unread')}
              className="rounded-lg bg-white/15 px-2.5 py-1.5 hover:bg-white/25 transition"
            >
              {isAr ? 'غير مقروء' : 'Unread'}
            </button>
            <button
              type="button"
              onClick={() => runBulk(view === 'saved' ? 'unpin' : 'pin')}
              className="rounded-lg bg-white/15 px-2.5 py-1.5 hover:bg-white/25 transition"
            >
              {view === 'saved' ? (isAr ? 'إلغاء الحفظ' : 'Unpin') : isAr ? 'حفظ' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => runBulk(view === 'archived' ? 'unarchive' : 'archive')}
              className="rounded-lg bg-white/15 px-2.5 py-1.5 hover:bg-white/25 transition"
            >
              {view === 'archived' ? (isAr ? 'استعادة' : 'Restore') : isAr ? 'أرشفة' : 'Archive'}
            </button>
            <button
              type="button"
              onClick={() => runBulk('delete')}
              className="rounded-lg bg-rose-500/90 px-2.5 py-1.5 hover:bg-rose-600 transition"
            >
              {isAr ? 'حذف' : 'Delete'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Feed */}
      {loadingView && flatVisible.length === 0 ? (
        <LoadingSkeleton label={isAr ? 'جاري تحميل الإشعارات...' : 'Loading notifications...'} />
      ) : grouped.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white px-6 py-14 text-center shadow-xs">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e8f5ee] text-[#18442e]">
            <CheckCircleIcon className="h-6 w-6" />
          </div>
          <h3 className="m-0 text-base font-semibold text-slate-900">
            {view === 'unread'
              ? isAr ? 'تمت قراءة جميع الإشعارات' : "You're all caught up"
              : view === 'saved'
                ? isAr ? 'لا توجد إشعارات محفوظة' : 'No saved notifications'
                : view === 'snoozed'
                  ? isAr ? 'لا توجد إشعارات مؤجلة' : 'No snoozed notifications'
                  : view === 'archived'
                    ? isAr ? 'الأرشيف فارغ' : 'Archive is empty'
                    : isAr ? 'لا توجد إشعارات حالياً' : 'Inbox is clear'}
          </h3>
          <p className="mt-1.5 mb-0 mx-auto max-w-md text-[13px] text-slate-500">
            {isAr
              ? 'ستظهر هنا تحديثات المشاريع، العروض، المدفوعات، وتذاكر الدعم فور حدوثها.'
              : 'Project milestones, proposals, payment events, and support updates will appear here in real time.'}
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.map((group) => (
            <section key={group.key} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="m-0 text-[11.5px] font-bold uppercase tracking-wider text-slate-400">
                  {group.label}
                </h2>
                <span className="text-[11.5px] font-medium text-slate-400">
                  {group.items.length}
                </span>
              </div>

              <div className="rounded-2xl border border-slate-200/80 bg-white shadow-xs divide-y divide-slate-100">
                {group.items.map((item) => {
                  const unread = !item.readAt;
                  const meta = kindMeta(item.kind, isAr);
                  const Icon = meta.Icon;
                  const idxInFlat = flatVisible.findIndex((r) => r.id === item.id);
                  const isFocused = idxInFlat === focusIndex;
                  const isSelected = selectedIds.has(item.id);

                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => setFocusIndex(idxInFlat)}
                      className={`notification-item group relative flex items-start gap-3 px-4 py-3.5 transition ${
                        isFocused ? 'ring-1 ring-inset ring-[#18442e]/35' : ''
                      } ${
                        isSelected
                          ? 'bg-[#e8f5ee]/55'
                          : unread
                            ? 'bg-[#f6fbf8] hover:bg-[#eff7f2]'
                            : 'bg-white hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Selection Checkbox */}
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(item.id)}
                        className="mt-3 h-4 w-4 rounded border-slate-300 accent-[#18442e] shrink-0 cursor-pointer"
                        aria-label={`Select ${item.title}`}
                      />

                      {/* Actor Avatar OR Category Icon */}
                      <div className="notification-avatar relative mt-0.5 shrink-0">
                        {item.actorAvatarUrl ? (
                          <img
                            src={item.actorAvatarUrl}
                            alt={item.actorName ?? ''}
                            className="h-10 w-10 rounded-xl object-cover border border-slate-200"
                          />
                        ) : (
                          <div
                            className={`flex h-10 w-10 items-center justify-center rounded-xl border ${meta.badgeBg} ${meta.badgeText}`}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                        )}
                        {unread ? (
                          <span className="absolute -top-1 -end-1 h-2.5 w-2.5 rounded-full bg-[#18442e] ring-2 ring-white" />
                        ) : null}
                      </div>

                      {/* Main Content */}
                      <div
                        className="notification-body flex-1 min-w-0 cursor-pointer"
                        onClick={() => openNotification(item)}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.priority === 'urgent' ? (
                            <span className="inline-flex items-center rounded-md bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                              {isAr ? 'عاجل' : 'Urgent'}
                            </span>
                          ) : item.priority === 'high' ? (
                            <span className="inline-flex items-center rounded-md bg-amber-100 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                              {isAr ? 'مهم' : 'High'}
                            </span>
                          ) : null}

                          <span
                            className={`text-[14px] leading-snug ${
                              unread ? 'font-semibold text-slate-900' : 'font-medium text-slate-700'
                            }`}
                          >
                            {item.title}
                          </span>

                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${meta.pillStyle}`}
                          >
                            {meta.pillLabel}
                          </span>

                          {item.pinnedAt ? (
                            <BookmarkSolid className="h-3.5 w-3.5 text-amber-500" />
                          ) : null}
                        </div>

                        {item.body ? (
                          <p className="mt-1 mb-0 text-[13px] text-slate-600 leading-relaxed line-clamp-2">
                            {item.body}
                          </p>
                        ) : null}

                        {/* Structured Metadata Chips */}
                        {item.metadata || item.snoozedUntil ? (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                            {item.metadata?.projectTitle ? (
                              <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                                {item.metadata.projectTitle}
                              </span>
                            ) : null}
                            {item.metadata?.amount ? (
                              <span className="rounded-lg bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 font-bold text-emerald-800">
                                {item.metadata.amount} {item.metadata.currency ?? ''}
                              </span>
                            ) : null}
                            {item.metadata?.statusLabel ? (
                              <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                                {item.metadata.statusLabel}
                              </span>
                            ) : null}
                            {item.snoozedUntil && new Date(item.snoozedUntil) > new Date() ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 border border-amber-200 px-2 py-0.5 font-semibold text-amber-800">
                                <ClockIcon className="h-3 w-3" />
                                {isAr ? 'مؤجل حتى' : 'Snoozed until'}{' '}
                                {new Date(item.snoozedUntil).toLocaleString(isAr ? 'ar-EG' : 'en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  hour: 'numeric',
                                  minute: '2-digit'
                                })}
                              </span>
                            ) : null}
                          </div>
                        ) : null}

                        <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-slate-400">
                          {item.actorName ? (
                            <>
                              <span className="font-medium text-slate-500">{item.actorName}</span>
                              <span>·</span>
                            </>
                          ) : null}
                          <time dateTime={item.createdAt}>
                            {formatRelativeTime(item.createdAt, locale)}
                          </time>
                        </div>
                      </div>

                      {/* Inline Action Buttons */}
                      <div className="notification-actions flex items-center gap-1 shrink-0 self-center relative">
                        <button
                          type="button"
                          onClick={() =>
                            runAction({
                              action: item.pinnedAt ? 'unpin' : 'pin',
                              notificationId: item.id
                            })
                          }
                          title={item.pinnedAt ? (isAr ? 'إلغاء الحفظ' : 'Unsave') : isAr ? 'حفظ' : 'Save'}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-transparent hover:border-slate-200 hover:bg-white text-slate-400 hover:text-amber-600 transition"
                        >
                          {item.pinnedAt ? (
                            <BookmarkSolid className="h-4 w-4 text-amber-500" />
                          ) : (
                            <BookmarkIcon className="h-4 w-4" />
                          )}
                        </button>

                        {/* Snooze Popover */}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenSnoozeId((cur) => (cur === item.id ? null : item.id))
                            }
                            title={isAr ? 'تأجيل (Snooze)' : 'Snooze'}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-transparent hover:border-slate-200 hover:bg-white text-slate-400 hover:text-slate-800 transition"
                          >
                            <ClockIcon className="h-4 w-4" />
                          </button>
                          {openSnoozeId === item.id ? (
                            <div className="absolute end-0 top-9 z-40 w-44 rounded-xl border border-slate-200 bg-white py-1 shadow-xl text-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  runAction({ action: 'snooze', notificationId: item.id, preset: '1h' })
                                }
                                className="w-full px-3 py-1.5 text-start hover:bg-slate-50 text-slate-700"
                              >
                                {isAr ? 'بعد ساعة' : 'In 1 hour'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction({
                                    action: 'snooze',
                                    notificationId: item.id,
                                    preset: 'tomorrow'
                                  })
                                }
                                className="w-full px-3 py-1.5 text-start hover:bg-slate-50 text-slate-700"
                              >
                                {isAr ? 'غداً 9 صباحاً' : 'Tomorrow 9:00 AM'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  runAction({
                                    action: 'snooze',
                                    notificationId: item.id,
                                    preset: 'next_week'
                                  })
                                }
                                className="w-full px-3 py-1.5 text-start hover:bg-slate-50 text-slate-700"
                              >
                                {isAr ? 'الأسبوع القادم' : 'Next week'}
                              </button>
                              {item.snoozedUntil ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    runAction({
                                      action: 'snooze',
                                      notificationId: item.id,
                                      preset: 'clear'
                                    })
                                  }
                                  className="w-full px-3 py-1.5 text-start hover:bg-slate-50 text-emerald-700 font-semibold border-t border-slate-100"
                                >
                                  {isAr ? 'إلغاء التأجيل' : 'Unsnooze now'}
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            runAction({
                              action: unread ? 'mark_read' : 'mark_unread',
                              notificationId: item.id
                            })
                          }
                          title={unread ? (isAr ? 'تعليم كمقروء' : 'Mark read') : isAr ? 'تعليم كغير مقروء' : 'Mark unread'}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-transparent hover:border-slate-200 hover:bg-white text-slate-400 hover:text-[#18442e] transition"
                        >
                          {unread ? (
                            <CheckIcon className="h-4 w-4" />
                          ) : (
                            <EnvelopeOpenIcon className="h-4 w-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            runAction({
                              action: item.archivedAt ? 'unarchive' : 'archive',
                              notificationId: item.id
                            })
                          }
                          title={item.archivedAt ? (isAr ? 'استعادة' : 'Unarchive') : isAr ? 'أرشفة' : 'Archive'}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-transparent hover:border-slate-200 hover:bg-white text-slate-400 hover:text-slate-900 transition"
                        >
                          <ArchiveBoxIcon className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            runAction({ action: 'delete', notificationId: item.id })
                          }
                          title={isAr ? 'حذف' : 'Delete'}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-transparent hover:border-rose-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition"
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => openNotification(item)}
                          className="ms-1 inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 bg-white text-[12px] font-semibold text-slate-700 hover:border-[#18442e]/40 hover:text-[#18442e] transition"
                        >
                          <span>{item.metadata?.ctaLabel ?? (isAr ? 'فتح' : 'Open')}</span>
                          <ArrowUpRightIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* ─── Slide-Over Delivery Preferences Matrix Drawer ────────────── */}
      {prefsOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setPrefsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-md bg-white shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h3 className="m-0 text-base font-bold text-slate-900">
                  {isAr ? 'تفضيلات الإشعارات' : 'Notification Preferences'}
                </h3>
                <p className="m-0 text-xs text-slate-500 mt-0.5">
                  {isAr
                    ? 'تحكم في قنوات التنبيه وساعات الهدوء لكل تصنيف.'
                    : 'Control channels, sound, and quiet hours per category.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrefsOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {!prefs ? (
                <LoadingSkeleton label={isAr ? 'جاري التحميل...' : 'Loading preferences...'} rows={2} />
              ) : (
                <>
                  {/* Per-category Matrix */}
                  <div className="space-y-2">
                    <h4 className="m-0 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {isAr ? 'قنوات الإشعار حسب التصنيف' : 'Channels by Category'}
                    </h4>
                    <div className="rounded-2xl border border-slate-200 overflow-x-auto">
                      <table className="w-full text-xs" data-table-native>
                        <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3 text-start font-semibold">
                              {isAr ? 'التصنيف' : 'Category'}
                            </th>
                            <th className="py-2.5 px-2 text-center font-semibold">
                              {isAr ? 'الموقع' : 'In-App'}
                            </th>
                            <th className="py-2.5 px-2 text-center font-semibold">
                              {isAr ? 'الإيميل' : 'Email'}
                            </th>
                            <th className="py-2.5 px-2 text-center font-semibold">
                              {isAr ? 'صوت' : 'Sound'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(
                            [
                              { key: 'deals', label: isAr ? 'المشاريع والعروض' : 'Projects & Deals' },
                              { key: 'payments', label: isAr ? 'المدفوعات والفوترة' : 'Payments & Billing' },
                              { key: 'support', label: isAr ? 'الدعم والنزاعات' : 'Support & Disputes' },
                              { key: 'system', label: isAr ? 'تحديثات النظام' : 'System Updates' }
                            ] as Array<{ key: NotificationCategoryKey; label: string }>
                          ).map((row) => (
                            <tr key={row.key}>
                              <td className="py-3 px-3 font-semibold text-slate-800">
                                {row.label}
                              </td>
                              {(['inApp', 'email', 'sound'] as const).map((channel) => (
                                <td key={channel} className="py-3 px-2 text-center">
                                  <input
                                    type="checkbox"
                                    checked={prefs.matrix[row.key][channel]}
                                    onChange={(e) => {
                                      const next: PrefsPayload = {
                                        ...prefs,
                                        matrix: {
                                          ...prefs.matrix,
                                          [row.key]: {
                                            ...prefs.matrix[row.key],
                                            [channel]: e.target.checked
                                          }
                                        }
                                      };
                                      void savePreferences(next);
                                    }}
                                    className="h-4 w-4 rounded accent-[#18442e] cursor-pointer"
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Sound & Browser Desktop Alerts */}
                  <div className="space-y-3">
                    <h4 className="m-0 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {isAr ? 'التنبيهات اللحظية' : 'Real-Time Alerts'}
                    </h4>
                    <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                      <div className="flex items-center gap-3">
                        <SpeakerWaveIcon className="h-5 w-5 text-[#18442e]" />
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {isAr ? 'صوت الإشعارات' : 'Notification sound'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {isAr ? 'نغمة خفيفة عند وصول إشعار جديد' : 'Subtle chime when a live alert arrives'}
                          </div>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={prefs.soundEnabled}
                        onChange={(e) =>
                          void savePreferences({ ...prefs, soundEnabled: e.target.checked })
                        }
                        className="h-4 w-4 accent-[#18442e]"
                      />
                    </label>

                    <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3.5 cursor-pointer hover:bg-slate-50">
                      <div className="flex items-center gap-3">
                        <BellIcon className="h-5 w-5 text-[#18442e]" />
                        <div>
                          <div className="text-sm font-semibold text-slate-900">
                            {isAr ? 'إشعارات المتصفح (Desktop)' : 'Browser desktop alerts'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {isAr ? 'إظهار إشعار سطح المكتب حتى لو التبويب في الخلفية' : 'Show OS alerts even when tab is in background'}
                          </div>
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={prefs.browserPushEnabled}
                        onChange={() => void toggleBrowserPush()}
                        className="h-4 w-4 accent-[#18442e]"
                      />
                    </label>
                  </div>

                  {/* Quiet Hours */}
                  <div className="space-y-3">
                    <h4 className="m-0 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {isAr ? 'ساعات الهدوء (عدم الإزعاج)' : 'Quiet Hours (Do Not Disturb)'}
                    </h4>
                    <div className="rounded-xl border border-slate-200 p-3.5 space-y-3">
                      <label className="flex items-center justify-between gap-3 cursor-pointer">
                        <div className="flex items-center gap-3">
                          <MoonIcon className="h-5 w-5 text-indigo-600" />
                          <div>
                            <div className="text-sm font-semibold text-slate-900">
                              {isAr ? 'تفعيل ساعات الهدوء' : 'Enable quiet hours'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {isAr ? 'كتم الصوت وتنبيهات المتصفح خلال هذه الفترة' : 'Mute sound and desktop popups during this window'}
                            </div>
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={prefs.quietHoursEnabled}
                          onChange={(e) =>
                            void savePreferences({
                              ...prefs,
                              quietHoursEnabled: e.target.checked
                            })
                          }
                          className="h-4 w-4 accent-[#18442e]"
                        />
                      </label>

                      {prefs.quietHoursEnabled ? (
                        <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              {isAr ? 'من' : 'From'}
                            </label>
                            <input
                              type="time"
                              value={prefs.quietHoursStart}
                              onChange={(e) =>
                                void savePreferences({
                                  ...prefs,
                                  quietHoursStart: e.target.value
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              {isAr ? 'إلى' : 'Until'}
                            </label>
                            <input
                              type="time"
                              value={prefs.quietHoursEnd}
                              onChange={(e) =>
                                void savePreferences({
                                  ...prefs,
                                  quietHoursEnd: e.target.value
                                })
                              }
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
              <span className="text-emerald-700 font-semibold">
                {savingPrefs
                  ? isAr ? 'جاري الحفظ...' : 'Saving...'
                  : prefsSavedNotice
                    ? isAr ? '✓ تم حفظ التغييرات' : '✓ Preferences saved'
                    : ''}
              </span>
              <button
                type="button"
                onClick={() => setPrefsOpen(false)}
                className="rounded-xl bg-[#18442e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#133825]"
              >
                {isAr ? 'تم' : 'Done'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
