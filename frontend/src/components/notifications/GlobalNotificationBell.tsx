'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArchiveBoxIcon,
  ArrowUpRightIcon,
  BellIcon,
  CheckIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import { useLocale } from 'next-intl';
import { Link, useRouter } from '@/i18n/navigation';
import { playNotificationChime } from '@/components/messaging/chat-sound';

type BellNotification = {
  id: string;
  kind: string;
  title: string;
  body: string;
  href: string;
  priority: 'urgent' | 'high' | 'normal' | 'low';
  readAt: string | null;
  createdAt: string;
};

type LiveToast = {
  id: string;
  title: string;
  body: string;
  href: string;
  priority: string;
};

function isInQuietHours(enabled: boolean, start: string, end: string): boolean {
  if (!enabled) return false;
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const startMin = (sh ?? 22) * 60 + (sm ?? 0);
  const endMin = (eh ?? 8) * 60 + (em ?? 0);
  if (startMin <= endMin) {
    return cur >= startMin && cur < endMin;
  }
  return cur >= startMin || cur < endMin;
}

function relativeTime(iso: string, isAr: boolean): string {
  const sec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (sec < 60) return isAr ? 'الآن' : 'Now';
  const min = Math.floor(sec / 60);
  if (min < 60) return isAr ? `${min} د` : `${min}m`;
  const h = Math.floor(min / 60);
  if (h < 24) return isAr ? `${h} س` : `${h}h`;
  return isAr ? `${Math.floor(h / 24)} ي` : `${Math.floor(h / 24)}d`;
}

export function GlobalNotificationBell({
  initialUnreadCount
}: {
  initialUnreadCount: number;
}) {
  const locale = useLocale();
  const router = useRouter();
  const isAr = locale === 'ar';

  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'unread' | 'all'>('unread');
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [rows, setRows] = useState<BellNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [toasts, setToasts] = useState<LiveToast[]>([]);
  const prefsRef = useRef({
    soundEnabled: true,
    browserPushEnabled: false,
    quietHoursEnabled: false,
    quietHoursStart: '22:00',
    quietHoursEnd: '08:00'
  });
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Load user sound / quiet-hours prefs once
  useEffect(() => {
    void fetch('/api/notifications/preferences', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.preferences) {
          prefsRef.current = {
            soundEnabled: Boolean(data.preferences.soundEnabled),
            browserPushEnabled: Boolean(data.preferences.browserPushEnabled),
            quietHoursEnabled: Boolean(data.preferences.quietHoursEnabled),
            quietHoursStart: data.preferences.quietHoursStart ?? '22:00',
            quietHoursEnd: data.preferences.quietHoursEnd ?? '08:00'
          };
        }
      })
      .catch(() => {});
  }, []);

  const fetchList = useCallback(async (targetTab: 'unread' | 'all') => {
    setLoading(true);
    try {
      const view = targetTab === 'unread' ? 'unread' : 'inbox';
      const res = await fetch(`/api/notifications?view=${view}&limit=12`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { rows?: BellNotification[]; unreadCount?: number };
      if (Array.isArray(data.rows)) setRows(data.rows);
      if (typeof data.unreadCount === 'number') setUnreadCount(data.unreadCount);
    } finally {
      setLoading(false);
    }
  }, []);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Real-time SSE for live notification arrival + live badge sync
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/realtime/stream');
      es.addEventListener('realtime', (evt) => {
        try {
          const data = JSON.parse((evt as MessageEvent<string>).data) as {
            type: string;
            notification?: LiveToast;
          };
          if (data.type === 'notification:created') {
            setUnreadCount((c) => c + 1);
            const p = prefsRef.current;
            const quiet = isInQuietHours(
              p.quietHoursEnabled,
              p.quietHoursStart,
              p.quietHoursEnd
            );
            if (p.soundEnabled && !quiet) {
              playNotificationChime();
            }
            if (data.notification) {
              const toast = data.notification;
              setToasts((prev) => [...prev.slice(-2), toast]);
              setTimeout(() => {
                setToasts((prev) => prev.filter((t) => t.id !== toast.id));
              }, 6500);

              if (
                p.browserPushEnabled &&
                !quiet &&
                typeof window !== 'undefined' &&
                'Notification' in window &&
                Notification.permission === 'granted'
              ) {
                try {
                  new Notification(toast.title, { body: toast.body });
                } catch {
                  // ignore browser restrictions
                }
              }
            }
            if (open) void fetchList(tab);
          } else if (data.type === 'notification:updated') {
            void fetch('/api/notifications?view=unread&limit=1', { cache: 'no-store' })
              .then((r) => (r.ok ? r.json() : null))
              .then((d) => {
                if (typeof d?.unreadCount === 'number') setUnreadCount(d.unreadCount);
              })
              .catch(() => {});
            if (open) void fetchList(tab);
          }
        } catch {
          // ignore
        }
      });
    } catch {
      // EventSource unsupported
    }
    return () => {
      es?.close();
    };
  }, [fetchList, open, tab]);

  async function quickAction(
    notificationId: string,
    action: 'mark_read' | 'archive'
  ) {
    setRows((prev) => prev.filter((r) => r.id !== notificationId));
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, notificationId })
    });
    if (res.ok) {
      const data = (await res.json()) as { unreadCount?: number };
      if (typeof data.unreadCount === 'number') setUnreadCount(data.unreadCount);
      router.refresh();
    }
  }

  async function markAllRead() {
    setRows((prev) => prev.map((r) => ({ ...r, readAt: new Date().toISOString() })));
    setUnreadCount(0);
    await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'mark_all_read' })
    });
    router.refresh();
  }

  return (
    <>
      <div ref={containerRef} className="relative ms-auto flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            const next = !open;
            setOpen(next);
            if (next) void fetchList(tab);
          }}
          aria-label={isAr ? 'الإشعارات' : 'Notifications'}
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
        >
          <BellIcon className="h-5 w-5" />
          {unreadCount > 0 ? (
            <span className="absolute -top-1 -end-1 inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#18442e] px-1 text-[10px] font-bold text-white ring-2 ring-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </button>

        {open ? (
          <div
            dir={isAr ? 'rtl' : 'ltr'}
            className="absolute end-0 top-11 z-50 w-[min(390px,calc(100vw-1.5rem))] rounded-2xl border border-slate-200/90 bg-white shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-slate-900">
                  {isAr ? 'الإشعارات' : 'Notifications'}
                </span>
                {unreadCount > 0 ? (
                  <span className="rounded-full bg-[#e8f5ee] px-2 py-0.5 text-[11px] font-bold text-[#18442e]">
                    {unreadCount}
                  </span>
                ) : null}
              </div>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="text-[12px] font-semibold text-[#18442e] hover:underline"
                >
                  {isAr ? 'تعليم الكل كمقروء' : 'Mark all read'}
                </button>
              ) : null}
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-1 px-3 py-2 bg-slate-50/70 border-b border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setTab('unread');
                  void fetchList('unread');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  tab === 'unread'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {isAr ? 'غير مقروء' : 'Unread'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('all');
                  void fetchList('all');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  tab === 'all'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {isAr ? 'الكل' : 'All'}
              </button>
            </div>

            {/* Rows */}
            <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100">
              {loading && rows.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  {isAr ? 'جاري التحميل...' : 'Loading...'}
                </div>
              ) : rows.length === 0 ? (
                <div className="py-10 px-6 text-center">
                  <p className="m-0 text-sm font-semibold text-slate-800">
                    {isAr ? 'لا توجد إشعارات جديدة' : "You're all caught up"}
                  </p>
                  <p className="mt-1 mb-0 text-xs text-slate-400">
                    {isAr
                      ? 'ستظهر التحديثات الجديدة هنا لحظياً.'
                      : 'New project, payment, and support alerts will appear live.'}
                  </p>
                </div>
              ) : (
                rows.map((item) => (
                  <div
                    key={item.id}
                    className={`group flex items-start gap-2.5 px-4 py-3 transition ${
                      !item.readAt ? 'bg-[#f6fbf8] hover:bg-[#edf6f1]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className="flex-1 min-w-0 cursor-pointer"
                      onClick={() => {
                        setOpen(false);
                        if (!item.readAt) {
                          void fetch('/api/notifications', {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ action: 'mark_read', notificationId: item.id }),
                            keepalive: true
                          });
                          setUnreadCount((c) => Math.max(0, c - 1));
                        }
                        router.push(item.href);
                      }}
                    >
                      <div className="flex items-center gap-1.5">
                        {!item.readAt ? (
                          <span className="h-2 w-2 rounded-full bg-[#18442e] shrink-0" />
                        ) : null}
                        {item.priority === 'urgent' ? (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-rose-700">
                            {isAr ? 'عاجل' : 'Urgent'}
                          </span>
                        ) : null}
                        <span className="truncate text-[13px] font-semibold text-slate-900">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-0.5 mb-0 text-[12px] text-slate-600 line-clamp-2">
                        {item.body}
                      </p>
                      <span className="mt-1 block text-[11px] text-slate-400">
                        {relativeTime(item.createdAt, isAr)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition shrink-0">
                      {!item.readAt ? (
                        <button
                          type="button"
                          onClick={() => quickAction(item.id, 'mark_read')}
                          title={isAr ? 'تعليم كمقروء' : 'Mark read'}
                          className="p-1 rounded-lg hover:bg-white text-slate-500 hover:text-[#18442e]"
                        >
                          <CheckIcon className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => quickAction(item.id, 'archive')}
                        title={isAr ? 'أرشفة' : 'Archive'}
                        className="p-1 rounded-lg hover:bg-white text-slate-500 hover:text-slate-900"
                      >
                        <ArchiveBoxIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-slate-100 bg-slate-50/80 px-4 py-2.5 flex items-center justify-between">
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#18442e] hover:underline no-underline"
              >
                <span>{isAr ? 'فتح مركز الإشعارات الكامل' : 'Open Notification Center'}</span>
                <ArrowUpRightIcon className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      {/* Live Real-Time Toast Popups */}
      {toasts.length > 0 ? (
        <div
          dir={isAr ? 'rtl' : 'ltr'}
          className="fixed bottom-4 end-4 z-[60] flex flex-col gap-2 w-[330px] max-w-[calc(100vw-2rem)]"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className="flex items-start gap-3 rounded-2xl border border-emerald-900/15 bg-white p-3.5 shadow-2xl"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#e8f5ee] text-[#18442e]">
                <BellIcon className="h-4 w-4" />
              </div>
              <button
                type="button"
                onClick={() => {
                  setToasts((prev) => prev.filter((t) => t.id !== toast.id));
                  router.push(toast.href);
                }}
                className="flex-1 min-w-0 text-start"
              >
                <div className="text-[13px] font-bold text-slate-900 truncate">{toast.title}</div>
                <div className="text-[12px] text-slate-600 line-clamp-2 mt-0.5">{toast.body}</div>
              </button>
              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="text-slate-400 hover:text-slate-700"
              >
                <XMarkIcon className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
    </>
  );
}
