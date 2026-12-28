'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NotificationMenu, type NotificationMenuItem } from './NotificationMenu';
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
  AdjustmentsHorizontalIcon,
  ListBulletIcon,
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
  const [selectionMode, setSelectionMode] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [shortcutsEnabled, setShortcutsEnabled] = useState(true);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const prefsRef = useRef<HTMLDivElement>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Delivery Preferences Slide-over Drawer
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [prefs, setPrefs] = useState<PrefsPayload | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSavedNotice, setPrefsSavedNotice] = useState(false);

  const fetchView = useCallback(async (targetView: NotificationView, background = false) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    if (!background) setLoadingView(true);
    setErrorBanner(null);
    try {
      const res = await fetch(`/api/notifications?view=${targetView}&limit=100`, {
        cache: 'no-store',
        signal: controller.signal
      });
      if (!res.ok) throw new Error('Failed');
      const data = (await res.json()) as {
        rows: SerializedNotification[];
        counts: NotificationViewCounts;
      };
      if (controller.signal.aborted) return;
      setRows(data.rows.map((row) => ({ ...row, ...localizeNotification(notificationText, locale, row) })));
      setCounts(data.counts);
      if (background) {
        const available = new Set(data.rows.map((row) => row.id));
        setSelectedIds((previous) => new Set([...previous].filter((id) => available.has(id))));
      } else {
        setSelectedIds(new Set());
        setFocusIndex(-1);
      }
    } catch {
      if (!controller.signal.aborted) {
        setErrorBanner(isAr ? 'تعذر تحديث قائمة الإشعارات.' : 'Could not refresh notifications.');
      }
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setLoadingView(false);
      }
    }
  }, [isAr, locale, notificationText]);

  useEffect(() => () => requestRef.current?.abort(), []);

  const switchView = useCallback((next: NotificationView) => {
    setView(next);
    void fetchView(next);
  }, [fetchView]);

  // Real-time SSE sync on /notifications
  useEffect(() => {
    let es: EventSource | null = null;
    let timer: number | undefined;
    try {
      es = new EventSource('/api/realtime/stream');
      es.addEventListener('realtime', (evt) => {
        try {
          const data = JSON.parse((evt as MessageEvent<string>).data) as { type: string };
          if (data.type === 'notification:created' || data.type === 'notification:updated') {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => void fetchView(view, true), 250);
          }
        } catch (error) {
          console.warn('Invalid notification event', error);
        }
      });
    } catch (error) {
      console.warn('Notification updates unavailable', error);
    }
    return () => {
      window.clearTimeout(timer);
      es?.close();
    };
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

  function clearSelection() {
    setSelectedIds(new Set());
  }

  const runAction = useCallback(
    async (payload: Record<string, unknown>) => {
      try {
        const res = await fetch('/api/notifications', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          setSelectedIds(new Set());
          await fetchView(view, true);
          router.refresh();
        } else {
          setErrorBanner(isAr ? 'تعذر تنفيذ الإجراء.' : 'Action failed. Please retry.');
        }
      } catch {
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
        }).catch((error: unknown) => console.warn('Could not mark notification as read', error));
      }
      router.push(row.href);
    },
    [router]
  );

  // Keyboard shortcuts apply only while focus is within the notification list.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!shortcutsEnabled || prefsOpen || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (!target?.closest('[data-notification-list]')) return;
      if (target.closest('input, textarea, select, [contenteditable="true"], [data-notification-menu]')) return;

      if (e.key === '?') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (flatVisible.length === 0) return;
      const rowElement = target.closest<HTMLElement>('[data-notification-id]');
      const rowIndex = rowElement ? flatVisible.findIndex((row) => row.id === rowElement.dataset.notificationId) : -1;
      const currentIndex = rowIndex >= 0 ? rowIndex : focusIndex;

      if (e.key === 'j' || e.key === 'k' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const forward = e.key === 'j' || e.key === 'ArrowDown';
        const next = forward ? Math.min(flatVisible.length - 1, currentIndex + 1) : Math.max(0, currentIndex - 1);
        setFocusIndex(next);
        const id = flatVisible[next]?.id;
        const elements = document.querySelectorAll<HTMLElement>('[data-notification-id]');
        for (const element of elements) {
          if (element.dataset.notificationId === id) {
            element.querySelector<HTMLButtonElement>('.nc-title')?.focus();
            break;
          }
        }
      } else if (currentIndex >= 0 && currentIndex < flatVisible.length) {
        const focused = flatVisible[currentIndex]!;
        if (e.key === 'Enter') {
          if (target.closest('button, a')) return;
          e.preventDefault();
          openNotification(focused);
        } else if (e.key === 'm') {
          e.preventDefault();
          void runAction({ action: focused.readAt ? 'mark_unread' : 'mark_read', notificationId: focused.id });
        } else if (e.key === 'e') {
          e.preventDefault();
          void runAction({ action: focused.archivedAt ? 'unarchive' : 'archive', notificationId: focused.id });
        } else if (e.key === 's') {
          e.preventDefault();
          void runAction({ action: focused.pinnedAt ? 'unpin' : 'pin', notificationId: focused.id });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flatVisible, focusIndex, openNotification, runAction, shortcutsEnabled, prefsOpen]);

  useEffect(() => {
    if (!prefsOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = prefsRef.current;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog?.querySelector<HTMLElement>('button')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPrefsOpen(false);
      } else if (event.key === 'Tab' && dialog) {
        const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]'
        )).filter((element) => element.getClientRects().length > 0);
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [prefsOpen]);

  // Load Preferences Drawer
  async function openPrefsDrawer() {
    setPrefsOpen(true);
    setPrefsSavedNotice(false);
    setPrefsError(null);
    try {
      const res = await fetch('/api/notifications/preferences', { cache: 'no-store' });
      if (!res.ok) throw new Error('Failed');
      const data = (await res.json()) as { preferences: PrefsPayload };
      setPrefs(data.preferences);
    } catch {
      setPrefsError(isAr ? 'تعذر تحميل تفضيلات الإشعارات.' : 'Could not load notification preferences.');
    }
  }

  async function savePreferences(next: PrefsPayload) {
    const previous = prefs;
    setPrefs(next);
    setSavingPrefs(true);
    setPrefsSavedNotice(false);
    setPrefsError(null);
    try {
      const res = await fetch('/api/notifications/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next)
      });
      if (!res.ok) throw new Error('Failed');
      setPrefsSavedNotice(true);
      setTimeout(() => setPrefsSavedNotice(false), 2000);
    } catch {
      setPrefs(previous);
      setPrefsError(isAr ? 'تعذر حفظ التفضيلات. حاول مرة أخرى.' : 'Could not save preferences. Please try again.');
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
    const ids = flatVisible.filter((row) => selectedIds.has(row.id)).map((row) => row.id);
    if (ids.length === 0) return;
    await runAction({ action: 'bulk', bulkAction, notificationIds: ids });
  }

  const allSelected = flatVisible.length > 0 && selectedIds.size === flatVisible.length;
  const activeFilters = Number(category !== 'all') + Number(priorityFilter !== 'all');
  const views: Array<{ key: NotificationView; label: string; count: number; Icon: typeof BellIcon }> = [
    { key: 'inbox', label: isAr ? 'الوارد' : 'Inbox', count: counts.inbox, Icon: InboxIcon },
    { key: 'unread', label: isAr ? 'غير مقروء' : 'Unread', count: counts.unread, Icon: BellAlertIcon },
    { key: 'saved', label: isAr ? 'المحفوظة' : 'Saved', count: counts.saved, Icon: BookmarkIcon },
    { key: 'snoozed', label: isAr ? 'المؤجلة' : 'Snoozed', count: counts.snoozed, Icon: ClockIcon },
    { key: 'archived', label: isAr ? 'الأرشيف' : 'Archived', count: counts.archived, Icon: ArchiveBoxIcon }
  ];

  function finishSelection() {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }

  const viewMenuItems: NotificationMenuItem[] = views.slice(2).map((tab) => ({
    label: `${tab.label} (${tab.count})`,
    Icon: tab.Icon,
    value: tab.key
  }));

  return (
    <div className="notifications-center space-y-4" dir={isAr ? 'rtl' : 'ltr'}>
      <div className="nc-panel">
        <div className="nc-toolbar">
          <nav className="nc-tabs" aria-label={isAr ? 'أقسام الإشعارات' : 'Notification views'}>
            {views.filter((tab) => tab.key === 'inbox' || tab.key === 'unread' || tab.key === view).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => switchView(tab.key)}
                aria-pressed={view === tab.key}
                className="nc-tab"
              >
                <span>{tab.label}</span>
                {tab.count > 0 ? <span className="nc-count">{tab.count}</span> : null}
              </button>
            ))}
          </nav>

          <div className="nc-toolbar-actions">
            {counts.unread > 0 ? (
              <button
                type="button"
                onClick={() => void runAction({ action: 'mark_all_read' })}
                className="nc-text-button"
              >
                <CheckIcon aria-hidden="true" className="h-4 w-4" />
                <span>{isAr ? 'تعليم الكل كمقروء' : 'Mark all read'}</span>
              </button>
            ) : null}
            <NotificationMenu
              label={isAr ? 'خيارات الإشعارات' : 'Notification options'}
              isAr={isAr}
              onValueChange={(value) => {
                const next = views.find((tab) => tab.key === value);
                if (next) switchView(next.key);
              }}
              items={[
                ...viewMenuItems,
                {
                  label: selectionMode
                    ? (isAr ? 'إنهاء التحديد' : 'Finish selecting')
                    : (isAr ? 'تحديد إشعارات' : 'Select notifications'),
                  Icon: ListBulletIcon,
                  separated: true,
                  onSelect: () => selectionMode ? finishSelection() : setSelectionMode(true)
                },
                {
                  label: isAr ? 'إعدادات الإشعارات' : 'Notification preferences',
                  Icon: Cog6ToothIcon,
                  onSelect: () => void openPrefsDrawer()
                },
                {
                  label: isAr ? 'اختصارات لوحة المفاتيح' : 'Keyboard shortcuts',
                  onSelect: () => setShowShortcuts((value) => !value)
                }
              ]}
            />
          </div>
        </div>

        <div className="nc-search-row">
          <div className="nc-search">
            <MagnifyingGlassIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                clearSelection();
              }}
              aria-label={isAr ? 'ابحث في الإشعارات' : 'Search notifications'}
              placeholder={isAr ? 'ابحث في الإشعارات...' : 'Search notifications...'}
            />
            {search ? (
              <button type="button" onClick={() => { setSearch(''); clearSelection(); }} className="nc-clear-search" aria-label={isAr ? 'مسح البحث' : 'Clear search'}>
                <XMarkIcon aria-hidden="true" className="h-4 w-4" />
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className="nc-filter-button"
            aria-expanded={filtersOpen}
            aria-controls="notification-filters"
            onClick={() => setFiltersOpen((value) => !value)}
          >
            <AdjustmentsHorizontalIcon aria-hidden="true" className="h-4 w-4" />
            <span>{isAr ? 'تصفية' : 'Filter'}</span>
            {activeFilters > 0 ? <span className="nc-count">{activeFilters}</span> : null}
          </button>
        </div>

        {filtersOpen ? (
          <div id="notification-filters" className="nc-filters">
            <label>
              <span>{isAr ? 'التصنيف' : 'Topic'}</span>
              <select value={category} onChange={(e) => { setCategory(e.target.value as CategoryFilter); clearSelection(); }}>
                <option value="all">{isAr ? 'كل التصنيفات' : 'All topics'}</option>
                <option value="deals">{isAr ? 'المشاريع والعروض' : 'Projects & Deals'}</option>
                <option value="payments">{isAr ? 'المدفوعات' : 'Payments'}</option>
                <option value="support">{isAr ? 'الدعم والنزاعات' : 'Support'}</option>
              </select>
            </label>
            <label>
              <span>{isAr ? 'الأولوية' : 'Priority'}</span>
              <select value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value as PriorityFilter); clearSelection(); }}>
                <option value="all">{isAr ? 'كل الأولويات' : 'Any priority'}</option>
                <option value="urgent">{isAr ? 'عاجل' : 'Urgent'}</option>
                <option value="high">{isAr ? 'مهم' : 'High'}</option>
              </select>
            </label>
            {activeFilters > 0 ? (
              <button type="button" className="nc-text-button" onClick={() => { setCategory('all'); setPriorityFilter('all'); clearSelection(); }}>
                {isAr ? 'مسح عوامل التصفية' : 'Clear filters'}
              </button>
            ) : null}
          </div>
        ) : null}

        {showShortcuts ? (
          <div className="nc-shortcuts">
            <div className="flex flex-wrap items-center gap-3">
              <span><kbd>J</kbd> / <kbd>K</kbd> {isAr ? 'التنقل' : 'Navigate'}</span>
              <span><kbd>Enter</kbd> {isAr ? 'فتح' : 'Open'}</span>
              <span><kbd>M</kbd> {isAr ? 'مقروء/غير مقروء' : 'Read/Unread'}</span>
              <span><kbd>S</kbd> {isAr ? 'حفظ' : 'Pin/Save'}</span>
              <span><kbd>E</kbd> {isAr ? 'أرشفة' : 'Archive'}</span>
            </div>
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={shortcutsEnabled} onChange={(e) => setShortcutsEnabled(e.target.checked)} />
              {isAr ? 'تفعيل الاختصارات' : 'Enable shortcuts'}
            </label>
            <button type="button" onClick={() => setShowShortcuts(false)} className="nc-icon-button" aria-label={isAr ? 'إغلاق الاختصارات' : 'Close keyboard shortcuts'}>
              <XMarkIcon aria-hidden="true" className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        {selectionMode ? (
          <div className="nc-selection" role="region" aria-label={isAr ? 'تحديد الإشعارات' : 'Notification selection'}>
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                disabled={flatVisible.length === 0}
                className="h-4 w-4 rounded accent-[#18442e]"
              />
              <span>{isAr ? 'تحديد الكل' : 'Select all'}</span>
            </label>
            <span role="status">{isAr ? `تم تحديد ${selectedIds.size}` : `${selectedIds.size} selected`}</span>
            <div className="nc-selection-actions">
              {selectedIds.size > 0 ? (
                <>
                  <button type="button" className="nc-text-button" onClick={() => setSelectedIds(new Set())}>
                    {isAr ? 'إلغاء التحديد' : 'Clear selection'}
                  </button>
                  <NotificationMenu
                    label={isAr ? 'إجراءات الإشعارات المحددة' : 'Actions for selected notifications'}
                    text={isAr ? 'إجراءات' : 'Actions'}
                    isAr={isAr}
                    items={[
                      { label: isAr ? 'تعليم كمقروء' : 'Mark read', Icon: CheckIcon, onSelect: () => void runBulk('mark_read') },
                      { label: isAr ? 'تعليم كغير مقروء' : 'Mark unread', Icon: EnvelopeOpenIcon, onSelect: () => void runBulk('mark_unread') },
                      {
                        label: view === 'saved' ? (isAr ? 'إلغاء الحفظ' : 'Unpin') : (isAr ? 'حفظ' : 'Save'),
                        Icon: BookmarkIcon,
                        onSelect: () => void runBulk(view === 'saved' ? 'unpin' : 'pin')
                      },
                      {
                        label: view === 'archived' ? (isAr ? 'استعادة' : 'Restore') : (isAr ? 'أرشفة' : 'Archive'),
                        Icon: ArchiveBoxIcon,
                        onSelect: () => void runBulk(view === 'archived' ? 'unarchive' : 'archive')
                      },
                      { label: isAr ? 'حذف' : 'Delete', Icon: TrashIcon, danger: true, separated: true, onSelect: () => void runBulk('delete') }
                    ]}
                  />
                </>
              ) : null}
              <button type="button" className="nc-text-button" onClick={finishSelection}>
                {isAr ? 'تم' : 'Done'}
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {errorBanner || unavailable ? (
        <div className="nc-error" role="alert">
          <span>{errorBanner ?? (isAr ? 'تعذر تحميل الإشعارات حالياً.' : 'Notifications are temporarily unavailable.')}</span>
          <button type="button" className="nc-text-button" onClick={() => void fetchView(view)}>
            {isAr ? 'إعادة المحاولة' : 'Try again'}
          </button>
        </div>
      ) : null}

      {/* Feed */}
      <div className="nc-feed" data-notification-list aria-busy={loadingView}>
        {loadingView ? (
          <LoadingSkeleton label={isAr ? 'جاري تحميل الإشعارات...' : 'Loading notifications...'} />
        ) : grouped.length === 0 ? (
          <div className="nc-empty">
            <CheckCircleIcon aria-hidden="true" className="mx-auto mb-3 h-8 w-8 text-[#18734e]" />
            <h2 className="m-0 text-base font-semibold text-slate-900">
              {search || activeFilters > 0
                ? (isAr ? 'لا توجد إشعارات مطابقة' : 'No matching notifications')
                : view === 'unread'
                  ? (isAr ? 'تمت قراءة جميع الإشعارات' : "You're all caught up")
                  : view === 'saved'
                    ? (isAr ? 'لا توجد إشعارات محفوظة' : 'No saved notifications')
                    : view === 'snoozed'
                      ? (isAr ? 'لا توجد إشعارات مؤجلة' : 'No snoozed notifications')
                      : view === 'archived'
                        ? (isAr ? 'الأرشيف فارغ' : 'Archive is empty')
                        : (isAr ? 'لا توجد إشعارات حالياً' : 'Inbox is clear')}
            </h2>
            <p className="mt-1.5 mb-0 mx-auto max-w-md text-[13px] text-slate-600">
              {isAr
                ? 'ستظهر هنا تحديثات المشاريع، العروض، المدفوعات، وتذاكر الدعم فور حدوثها.'
                : 'Project milestones, proposals, payment events, and support updates will appear here in real time.'}
            </p>
          </div>
        ) : (
          <div className="nc-list">
            {grouped.map((group) => (
              <section key={group.key} aria-label={group.label}>
                <h2 className="nc-group">{group.label}</h2>
                <ul className="nc-items">
                  {group.items.map((item) => {
                    const unread = !item.readAt;
                    const meta = kindMeta(item.kind, isAr);
                    const Icon = meta.Icon;
                    const isSelected = selectedIds.has(item.id);
                    const action = (name: string) => void runAction({ action: name, notificationId: item.id });

                    return (
                      <li
                        key={item.id}
                        data-notification-id={item.id}
                        className={`nc-item${unread ? ' is-unread' : ''}${isSelected ? ' is-selected' : ''}`}
                      >
                        {selectionMode ? (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(item.id)}
                            className="nc-checkbox"
                            aria-label={isAr ? `تحديد ${item.title}` : `Select ${item.title}`}
                          />
                        ) : null}

                        <div className="nc-avatar" aria-hidden="true">
                          {item.actorAvatarUrl ? (
                            <img src={item.actorAvatarUrl} alt="" width={36} height={36} loading="lazy" decoding="async" />
                          ) : (
                            <Icon className="h-5 w-5" />
                          )}
                        </div>

                        <div
                          className="notification-body nc-body"
                          onClick={() => selectionMode ? toggleSelect(item.id) : openNotification(item)}
                        >
                          <div className="nc-heading">
                            <button
                              type="button"
                              className="nc-title"
                              dir="auto"
                              onClick={(event) => {
                                event.stopPropagation();
                                if (selectionMode) toggleSelect(item.id);
                                else openNotification(item);
                              }}
                            >
                              {item.title}
                            </button>
                            {unread ? (
                              <span className="nc-unread">
                                <span className="sr-only">{isAr ? 'غير مقروء' : 'Unread'}</span>
                              </span>
                            ) : null}
                            {item.priority === 'urgent' ? (
                              <span className="nc-priority is-urgent">{isAr ? 'عاجل' : 'Urgent'}</span>
                            ) : item.priority === 'high' ? (
                              <span className="nc-priority">{isAr ? 'مهم' : 'High'}</span>
                            ) : null}
                            {item.pinnedAt ? (
                              <BookmarkSolid className="h-3.5 w-3.5 text-[#18734e]" aria-label={isAr ? 'محفوظ' : 'Saved'} role="img" />
                            ) : null}
                          </div>

                          {item.body ? <p className="nc-description" dir="auto">{item.body}</p> : null}

                          <div className="nc-meta">
                            <span>{meta.pillLabel}</span>
                            {item.actorName ? <span>{item.actorName}</span> : null}
                            <time dateTime={item.createdAt}>{formatRelativeTime(item.createdAt, locale)}</time>
                            {item.metadata?.projectTitle ? <span>{item.metadata.projectTitle}</span> : null}
                            {item.metadata?.amount ? <span dir="auto">{item.metadata.amount} {item.metadata.currency ?? ''}</span> : null}
                            {item.metadata?.statusLabel ? <span>{item.metadata.statusLabel}</span> : null}
                            {item.snoozedUntil && new Date(item.snoozedUntil) > new Date() ? (
                              <span className="inline-flex items-center gap-1">
                                <ClockIcon aria-hidden="true" className="h-3 w-3" />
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
                        </div>

                        <NotificationMenu
                          label={isAr ? `خيارات الإشعار: ${item.title}` : `Options for notification: ${item.title}`}
                          isAr={isAr}
                          items={[
                            {
                              label: item.metadata?.ctaLabel ?? (isAr ? 'فتح الإشعار' : 'Open notification'),
                              Icon: ArrowUpRightIcon,
                              onSelect: () => openNotification(item)
                            },
                            {
                              label: unread ? (isAr ? 'تعليم كمقروء' : 'Mark read') : (isAr ? 'تعليم كغير مقروء' : 'Mark unread'),
                              Icon: unread ? CheckIcon : EnvelopeOpenIcon,
                              onSelect: () => action(unread ? 'mark_read' : 'mark_unread')
                            },
                            {
                              label: item.pinnedAt ? (isAr ? 'إلغاء الحفظ' : 'Unsave') : (isAr ? 'حفظ' : 'Save'),
                              Icon: BookmarkIcon,
                              onSelect: () => action(item.pinnedAt ? 'unpin' : 'pin')
                            },
                            {
                              label: isAr ? 'تأجيل' : 'Snooze',
                              Icon: ClockIcon,
                              children: [
                                { label: isAr ? 'بعد ساعة' : 'In 1 hour', onSelect: () => void runAction({ action: 'snooze', notificationId: item.id, preset: '1h' }) },
                                { label: isAr ? 'غداً 9 صباحاً' : 'Tomorrow 9:00 AM', onSelect: () => void runAction({ action: 'snooze', notificationId: item.id, preset: 'tomorrow' }) },
                                { label: isAr ? 'الأسبوع القادم' : 'Next week', onSelect: () => void runAction({ action: 'snooze', notificationId: item.id, preset: 'next_week' }) },
                                ...(item.snoozedUntil ? [{
                                  label: isAr ? 'إلغاء التأجيل' : 'Unsnooze now',
                                  onSelect: () => void runAction({ action: 'snooze', notificationId: item.id, preset: 'clear' })
                                }] : [])
                              ]
                            },
                            {
                              label: item.archivedAt ? (isAr ? 'استعادة' : 'Unarchive') : (isAr ? 'أرشفة' : 'Archive'),
                              Icon: ArchiveBoxIcon,
                              onSelect: () => action(item.archivedAt ? 'unarchive' : 'archive')
                            },
                            {
                              label: isAr ? 'حذف' : 'Delete',
                              Icon: TrashIcon,
                              danger: true,
                              separated: true,
                              onSelect: () => action('delete')
                            }
                          ]}
                        />
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      {/* ─── Slide-Over Delivery Preferences Matrix Drawer ────────────── */}
      {prefsOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setPrefsOpen(false)}
        >
          <div
            ref={prefsRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="notification-preferences-title"
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-md bg-white shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <div>
                <h2 id="notification-preferences-title" className="m-0 text-base font-bold text-slate-900">
                  {isAr ? 'تفضيلات الإشعارات' : 'Notification Preferences'}
                </h2>
                <p className="m-0 text-xs text-slate-500 mt-0.5">
                  {isAr
                    ? 'تحكم في قنوات التنبيه وساعات الهدوء لكل تصنيف.'
                    : 'Control channels, sound, and quiet hours per category.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrefsOpen(false)}
                aria-label={isAr ? 'إغلاق تفضيلات الإشعارات' : 'Close notification preferences'}
                className="nc-icon-button"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {prefsError ? <p role="alert" className="m-0 text-sm text-rose-700">{prefsError}</p> : null}
              {!prefs ? (
                prefsError ? (
                  <button type="button" className="nc-text-button" onClick={() => void openPrefsDrawer()}>
                    {isAr ? 'إعادة المحاولة' : 'Try again'}
                  </button>
                ) : <LoadingSkeleton label={isAr ? 'جاري التحميل...' : 'Loading preferences...'} />
              ) : (
                <>
                  {/* Per-category Matrix */}
                  <div className="space-y-2">
                    <h3 className="m-0 text-xs font-bold uppercase tracking-wider text-slate-600">
                      {isAr ? 'قنوات الإشعار حسب التصنيف' : 'Channels by Category'}
                    </h3>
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
                                    aria-label={`${row.label}: ${channel === 'inApp' ? (isAr ? 'الموقع' : 'In-App') : channel === 'email' ? (isAr ? 'الإيميل' : 'Email') : (isAr ? 'صوت' : 'Sound')}`}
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
                    <h3 className="m-0 text-xs font-bold uppercase tracking-wider text-slate-600">
                      {isAr ? 'التنبيهات اللحظية' : 'Real-Time Alerts'}
                    </h3>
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
                    <h3 className="m-0 text-xs font-bold uppercase tracking-wider text-slate-600">
                      {isAr ? 'ساعات الهدوء (عدم الإزعاج)' : 'Quiet Hours (Do Not Disturb)'}
                    </h3>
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
                            <label htmlFor="notification-quiet-start" className="block text-xs font-semibold text-slate-600 mb-1">
                              {isAr ? 'من' : 'From'}
                            </label>
                            <input
                              type="time"
                              id="notification-quiet-start"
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
                            <label htmlFor="notification-quiet-end" className="block text-xs font-semibold text-slate-600 mb-1">
                              {isAr ? 'إلى' : 'Until'}
                            </label>
                            <input
                              type="time"
                              id="notification-quiet-end"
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
              <span className="text-emerald-700 font-semibold" role="status">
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
