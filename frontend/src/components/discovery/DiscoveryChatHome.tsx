'use client';

import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import {
  ArrowDownIcon,
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  ArrowUpIcon,
  Bars3BottomLeftIcon,
  ChatBubbleLeftRightIcon,
  CheckIcon,
  DocumentDuplicateIcon,
  DocumentTextIcon,
  MagnifyingGlassIcon,
  MicrophoneIcon,
  PaperClipIcon,
  PencilIcon,
  PlusIcon,
  SpeakerWaveIcon,
  StopCircleIcon,
  TrashIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import type {
  DiscoveryProgressMetrics,
  LiveBusinessBrief
} from '@blinkera/domain/conversational-discovery';
import { BrandLogo } from '@/components/BrandLogo';
import type { DiscoverySessionCardItem } from '@/components/discovery/DiscoverySessionList';
import { Link } from '@/i18n/navigation';
import { deleteDiscoverySessionAction } from '@/lib/server/discovery-actions';
import { ToastMessage } from '@/components/ToastMessage';

interface StarterSuggestion {
  label: string;
  prompt: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  attachmentName?: string | null;
}

function formatRelativeTime(iso: string, locale: string, isAr: boolean): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return isAr ? 'الآن' : 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return isAr ? `منذ ${mins} د` : `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return isAr ? `منذ ${hours} س` : `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return isAr ? `منذ ${days} ي` : `${days}d ago`;
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric'
  }).format(new Date(iso));
}

export interface InitialActiveDiscoverySession {
  sessionId: string;
  title: string;
  messages: ChatMessage[];
  brief: LiveBusinessBrief;
  metrics: DiscoveryProgressMetrics;
}

export function DiscoveryChatHome({
  locale,
  initialSessions,
  manualFormLabel,
  initialActiveSession = null
}: {
  locale: string;
  initialSessions: DiscoverySessionCardItem[];
  manualFormLabel: string;
  initialActiveSession?: InitialActiveDiscoverySession | null;
}) {
  const isAr = locale === 'ar';
  const [text, setText] = useState('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [briefDrawerOpen, setBriefDrawerOpen] = useState(false);
  const [sessions, setSessions] = useState(initialSessions);
  const [query, setQuery] = useState('');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  // In-place seamless conversation state (no page redirect!)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    initialActiveSession?.sessionId ?? null
  );
  const [activeTitle, setActiveTitle] = useState<string | null>(
    initialActiveSession?.title ?? null
  );
  const [messages, setMessages] = useState<ChatMessage[]>(
    initialActiveSession?.messages ?? []
  );
  const [liveBrief, setLiveBrief] = useState<LiveBusinessBrief | null>(
    initialActiveSession?.brief ?? null
  );
  const [liveMetrics, setLiveMetrics] = useState<DiscoveryProgressMetrics | null>(
    initialActiveSession?.metrics ?? null
  );
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const feedRef = useRef<HTMLDivElement | null>(null);
  const plusMenuRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  const hasStarted = messages.length > 0;
  const readyToProceed = Boolean(liveMetrics?.projectReadiness.readyToProceed);

  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages.length, sending]);

  const suggestions: StarterSuggestion[] = useMemo(
    () =>
      isAr
        ? [
            {
              label: 'تصنيع منتج جديد',
              prompt: 'عايز أصنّع أول تشغيلة لمنتج جديد ومحتاج أرتّب المواصفات والمصانع والتكلفة.'
            },
            {
              label: 'تجهيز وافتتاح مكان',
              prompt: 'عايز أفتح فرع جديد ومحتاج تشطيب داخلي ومعدات وموردين.'
            },
            {
              label: 'بناء تطبيق أو منصة',
              prompt: 'عندي فكرة تطبيق ومحتاج أرتّب المتطلبات التقنية والميزانية والجدول الزمني.'
            },
            {
              label: 'توريد وتغليف',
              prompt: 'محتاج موردين خامات وتغليف لبراند قائم بكميات منتظمة.'
            }
          ]
        : [
            {
              label: 'Manufacture a product',
              prompt: 'I want to manufacture a first production run of a new product and need help scoping specs, suppliers, and budget.'
            },
            {
              label: 'Open a physical space',
              prompt: 'I am planning to open a new commercial space and need fit-out, equipment, and branding.'
            },
            {
              label: 'Build software or an app',
              prompt: 'I want to build a digital platform and need to scope features, timeline, and budget.'
            },
            {
              label: 'Source materials & packaging',
              prompt: 'I need reliable suppliers for raw materials and custom packaging for my business.'
            }
          ],
    [isAr]
  );

  const filteredSessions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) =>
      [s.title, s.subtitle, s.location, s.budget]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [sessions, query]);

  function autoResize(el: HTMLTextAreaElement) {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }

  function handleChange(val: string) {
    setText(val);
    if (textareaRef.current) {
      autoResize(textareaRef.current);
    }
  }

  function handlePickSuggestion(prompt: string) {
    setText(prompt);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      autoResize(el);
      el.setSelectionRange(prompt.length, prompt.length);
    });
  }

  function handleResetNewChat() {
    setActiveSessionId(null);
    setActiveTitle(null);
    setMessages([]);
    setLiveBrief(null);
    setLiveMetrics(null);
    setAttachedFile(null);
    setBriefDrawerOpen(false);
    setChatError(null);
    setHistoryOpen(false);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/${locale}/discover`);
    }
    requestAnimationFrame(() => textareaRef.current?.focus());
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const content = text.trim();
    const fileToSend = attachedFile;
    if ((!content && !fileToSend) || sending) return;

    setChatError(null);
    setText('');
    setAttachedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }

    const optimisticUser: ChatMessage = {
      id: `opt-${Date.now()}`,
      role: 'user',
      content: content || (isAr ? `مرفق: ${fileToSend?.name ?? ''}` : `Attached: ${fileToSend?.name ?? ''}`),
      attachmentName: fileToSend?.name ?? null
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      let currentSessionId = activeSessionId;

      if (!currentSessionId) {
        const startText = content || (isAr ? `ملف مرفق: ${fileToSend?.name ?? 'document'}` : `Uploaded document: ${fileToSend?.name ?? 'document'}`);
        const res = await fetch('/api/discover/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: startText, locale: isAr ? 'ar' : 'en' })
        });
        const data = (await res.json()) as {
          ok?: boolean;
          error?: string;
          sessionId?: string;
          title?: string;
          reply?: string;
          brief?: LiveBusinessBrief;
          metrics?: DiscoveryProgressMetrics;
          messages?: Array<{
            id: string;
            role: 'user' | 'assistant' | 'system';
            content: string;
            metadata?: Record<string, unknown>;
          }>;
        };

        if (!res.ok || !data.ok || !data.sessionId) {
          throw new Error(data.error || (isAr ? 'تعذر بدء المحادثة.' : 'Could not start conversation.'));
        }

        currentSessionId = data.sessionId;
        setActiveSessionId(currentSessionId);
        setActiveTitle(data.title ?? startText.slice(0, 80));
        if (data.brief) setLiveBrief(data.brief);
        if (data.metrics) setLiveMetrics(data.metrics);

        if (typeof window !== 'undefined') {
          window.history.replaceState(null, '', `/${locale}/discover/${currentSessionId}`);
        }

        setSessions((prev) => [
          {
            id: currentSessionId!,
            title: data.title ?? startText.slice(0, 80),
            subtitle: startText.slice(0, 120),
            stage: data.metrics?.stage ?? 'DISCOVERY_IN_PROGRESS',
            stageLabel: isAr ? 'قيد الاستكمال' : 'In progress',
            statusBucket: data.metrics?.projectReadiness.readyToProceed ? 'ready' : 'in_progress',
            completenessScore: data.metrics?.informationCompleteness ?? 0,
            industryLabel: null,
            location: null,
            budget: null,
            requirementsCount: data.brief?.requirements.length ?? 0,
            projectId: null,
            updatedAtIso: new Date().toISOString()
          },
          ...prev
        ]);

        // If user did NOT attach a file on the first turn, we're done!
        if (!fileToSend) {
          const cleanMessages: ChatMessage[] = (data.messages ?? [])
            .filter((m) => m.metadata?.kind !== 'welcome')
            .map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              attachmentName: typeof m.metadata?.attachmentName === 'string' ? m.metadata.attachmentName : null
            }));
          setMessages(
            cleanMessages.length > 0
              ? cleanMessages
              : [
                  optimisticUser,
                  { id: `reply-${Date.now()}`, role: 'assistant', content: data.reply ?? '' }
                ]
          );
          return;
        }
      }

      // Send message (and optional attachment) to the active session
      let res: Response;
      if (fileToSend) {
        const fd = new FormData();
        if (content) fd.set('message', content);
        fd.set('file', fileToSend);
        res = await fetch(`/api/discover/${currentSessionId}/message`, {
          method: 'POST',
          body: fd
        });
      } else {
        res = await fetch(`/api/discover/${currentSessionId}/message`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: content })
        });
      }

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        brief?: LiveBusinessBrief;
        metrics?: DiscoveryProgressMetrics;
        messages?: Array<{
          id: string;
          role: 'user' | 'assistant' | 'system';
          content: string;
          metadata?: Record<string, unknown>;
        }>;
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || (isAr ? 'تعذر إرسال الرسالة.' : 'Could not send message.'));
      }

      if (data.brief) {
        setLiveBrief(data.brief);
        if (data.brief.title) setActiveTitle(data.brief.title);
      }
      if (data.metrics) {
        setLiveMetrics(data.metrics);
      }

      const cleanMessages: ChatMessage[] = (data.messages ?? [])
        .filter((m) => m.metadata?.kind !== 'welcome')
        .map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          attachmentName: typeof m.metadata?.attachmentName === 'string' ? m.metadata.attachmentName : null
        }));

      if (cleanMessages.length > 0) {
        setMessages(cleanMessages);
      }
    } catch (err) {
      setChatError(
        err instanceof Error
          ? err.message
          : isAr
            ? 'حدث خطأ أثناء الاتصال. حاول مرة تانية.'
            : 'Something went wrong. Please try again.'
      );
    } finally {
      setSending(false);
      requestAnimationFrame(() => textareaRef.current?.focus());
    }
  }

  function handleCopyMessage(id: string, content: string) {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    void navigator.clipboard.writeText(content).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    });
  }

  function handleSpeakMessage(id: string, content: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    if (speakingId === id) {
      synth.cancel();
      setSpeakingId(null);
      return;
    }
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(content);
    utterance.lang = /[\u0600-\u06FF]/.test(content) ? 'ar-EG' : 'en-US';
    utterance.onend = () => setSpeakingId((curr) => (curr === id ? null : curr));
    utterance.onerror = () => setSpeakingId((curr) => (curr === id ? null : curr));
    setSpeakingId(id);
    synth.speak(utterance);
  }

  function handleThreadScroll() {
    const el = feedRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distanceFromBottom > 140);
  }

  function scrollToBottom() {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }

  useEffect(() => {
    if (!plusMenuOpen) return;
    function onDocClick(e: MouseEvent) {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [plusMenuOpen]);

  function handleToggleDictation() {
    if (typeof window === 'undefined') return;
    if (isListening) {
      recognitionRef.current?.stop();
      recognitionRef.current = null;
      setIsListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setChatError(
        isAr
          ? 'المتصفح الحالي لا يدعم الإملاء الصوتي.'
          : 'Voice dictation is not supported in this browser.'
      );
      return;
    }
    const rec = new SpeechRec();
    rec.lang = isAr ? 'ar-EG' : 'en-US';
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript ?? '')
        .join(' ')
        .trim();
      if (transcript) {
        setText((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    rec.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };
    recognitionRef.current = rec;
    setIsListening(true);
    rec.start();
  }

  const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const lastUserMsg = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === 'user') return messages[i];
    }
    return null;
  }, [messages]);
  const lastAssistantMsg = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === 'assistant') return messages[i];
    }
    return null;
  }, [messages]);

  async function handlePatchLatestTurn(messageId: string, content: string) {
    if (!activeSessionId || sending || !content.trim()) return;
    setSending(true);
    setChatError(null);
    setEditingMsgId(null);
    try {
      const res = await fetch(`/api/discover/${activeSessionId}/message`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageId, content: content.trim() })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setChatError(data.error || (isAr ? 'تعذر تحديث الرسالة.' : 'Could not update message.'));
        return;
      }
      if (Array.isArray(data.messages)) {
        setMessages(
          data.messages
            .filter((m: { role: string }) => m.role === 'user' || m.role === 'assistant')
            .map((m: { id: string; role: 'user' | 'assistant'; content: string }) => ({
              id: m.id,
              role: m.role,
              content: m.content
            }))
        );
      }
      if (data.brief) setLiveBrief(data.brief);
      if (data.metrics) setLiveMetrics(data.metrics);
    } catch {
      setChatError(isAr ? 'تعذر الاتصال بالخادم.' : 'Network error.');
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if ((text.trim().length > 0 || attachedFile) && !sending) {
        void handleSend();
      }
    }
  }

  function handleDelete(sessionId: string) {
    setErrorMsg(null);
    setDeletingId(sessionId);
    startTransition(async () => {
      const res = await deleteDiscoverySessionAction(sessionId);
      setDeletingId(null);
      setConfirmingId(null);
      if (!res.ok) {
        setErrorMsg(res.error ?? (isAr ? 'تعذر حذف المحادثة.' : 'Could not delete conversation.'));
        return;
      }
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      if (activeSessionId === sessionId) {
        handleResetNewChat();
      }
    });
  }

  const canSend = (text.trim().length > 0 || Boolean(attachedFile)) && !sending;

  return (
    <div className="dch-shell">
      {/* Backdrop for either History or Brief Drawer */}
      {historyOpen || briefDrawerOpen ? (
        <div
          className="dch-backdrop"
          onClick={() => {
            setHistoryOpen(false);
            setBriefDrawerOpen(false);
          }}
          aria-hidden="true"
        />
      ) : null}

      {/* Collapsible History Drawer (Start Edge) */}
      <aside
        className={`dch-history ${historyOpen ? 'is-open' : ''}`}
        aria-label={isAr ? 'سجل المحادثات' : 'Conversation history'}
      >
        <div className="dch-history-head">
          <div className="flex items-center gap-2">
            <ChatBubbleLeftRightIcon className="h-4 w-4 text-emerald-700" />
            <span className="text-sm font-semibold text-slate-900">
              {isAr ? 'المحادثات السابقة' : 'History'}
            </span>
            <span className="dch-count-pill">{sessions.length}</span>
          </div>
          <button
            type="button"
            onClick={() => setHistoryOpen(false)}
            className="dch-icon-btn"
            aria-label={isAr ? 'إغلاق السجل' : 'Close history'}
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="dch-history-controls">
          <button
            type="button"
            onClick={handleResetNewChat}
            className="dch-new-chat-btn"
          >
            <PlusIcon className="h-4 w-4" />
            <span>{isAr ? 'محادثة جديدة' : 'New discovery'}</span>
          </button>

          {sessions.length > 0 ? (
            <div className="dch-search-wrap">
              <MagnifyingGlassIcon className="dch-search-icon" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isAr ? 'ابحث في محادثاتك...' : 'Search history…'}
                className="dch-search-input"
              />
            </div>
          ) : null}
        </div>

        {errorMsg ? <ToastMessage kind="error">{errorMsg}</ToastMessage> : null}

        <div className="dch-history-list">
          {filteredSessions.length === 0 ? (
            <div className="dch-history-empty">
              {sessions.length === 0
                ? isAr
                  ? 'لسه مفيش محادثات سابقة.'
                  : 'No previous conversations yet.'
                : isAr
                  ? 'مفيش نتائج مطابقة للبحث.'
                  : 'No matching conversations.'}
            </div>
          ) : (
            filteredSessions.map((session) => {
              const isConfirming = confirmingId === session.id;
              const isDeleting = deletingId === session.id;
              const dotClass =
                session.statusBucket === 'approved'
                  ? 'bg-emerald-600'
                  : session.statusBucket === 'ready'
                    ? 'bg-teal-500'
                    : 'bg-amber-400';

              const isActive = session.id === activeSessionId;
              return (
                <div
                  key={session.id}
                  className={`dch-history-item${isActive ? ' bg-[#eff7f2]' : ''}`}
                >
                  <Link
                    href={`/discover/${session.id}`}
                    className="dch-history-link"
                    onClick={() => setHistoryOpen(false)}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
                        <span className="truncate text-[13px] font-medium text-slate-800" dir="auto">
                          {session.title}
                        </span>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {formatRelativeTime(session.updatedAtIso, locale, isAr)}
                      </span>
                    </div>
                    {session.subtitle ? (
                      <p className="mt-1 line-clamp-1 text-xs text-slate-500" dir="auto">
                        {session.subtitle}
                      </p>
                    ) : null}
                  </Link>

                  {!session.projectId ? (
                    <div className="dch-history-actions">
                      {isConfirming ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => handleDelete(session.id)}
                            className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            {isAr ? 'حذف' : 'Delete'}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmingId(null)}
                            className="rounded-md px-1.5 py-0.5 text-[11px] text-slate-500 hover:bg-slate-100"
                          >
                            {isAr ? 'إلغاء' : 'Cancel'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmingId(session.id)}
                          aria-label={isAr ? 'حذف المحادثة' : 'Delete conversation'}
                          className="dch-delete-btn"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Optional Slide-Over Live Brief & Dynamic Criteria Drawer (End Edge) */}
      <aside
        className={`dch-brief-drawer ${briefDrawerOpen ? 'is-open' : ''}`}
        aria-label={isAr ? 'ملخص المشروع الحي' : 'Live project brief'}
      >
        <div className="dch-history-head">
          <div className="flex items-center gap-2">
            <DocumentTextIcon className="h-4 w-4 text-emerald-700" />
            <span className="text-sm font-semibold text-slate-900">
              {isAr ? 'ملخص المشروع الحي' : 'Live Project Brief'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBriefDrawerOpen(false)}
            className="dch-icon-btn"
            aria-label={isAr ? 'إغلاق الملخص' : 'Close brief'}
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-4">
          {liveMetrics ? (
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">
                  {isAr ? 'تغطية المعلومات' : 'Coverage'}
                </span>
                <span className="font-semibold text-slate-900">
                  {liveMetrics.stageReadiness.coveragePercent}%
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-600">
                  {isAr ? 'المؤكّد من العميل' : 'Customer confirmed'}
                </span>
                <span className="font-semibold text-emerald-700">
                  {liveMetrics.stageReadiness.confirmationPercent}%
                </span>
              </div>
              {liveMetrics.stageReadiness.blockingReasons.length > 0 ? (
                <ul className="mt-3 space-y-1 border-t border-slate-200/70 pt-2.5 text-[11px] text-slate-600">
                  {liveMetrics.stageReadiness.blockingReasons.slice(0, 4).map((reason) => (
                    <li key={reason} className="leading-snug">• {reason}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {liveBrief?.consultantState?.consultantAdvice ? (
            <div className="rounded-xl border border-[#cfe7d8] bg-[#eff7f2] p-3.5">
              <p className="m-0 text-[11px] font-semibold uppercase tracking-wide text-[#154d2e]">
                {isAr ? 'نصيحة المستشار' : 'Consultant Advice'}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#18442e]" dir="auto">
                {liveBrief.consultantState.consultantAdvice}
              </p>
            </div>
          ) : null}

          {liveBrief && liveBrief.dynamicAttributes.length > 0 ? (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {isAr ? 'معايير مشروعك الخاصة' : 'Project-Specific Criteria'}
              </p>
              <div className="space-y-2">
                {liveBrief.dynamicAttributes.map((attr) => (
                  <div
                    key={attr.key}
                    className="rounded-xl border border-slate-200/80 bg-white p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-800" dir="auto">
                        {isAr && attr.labelAr ? attr.labelAr : attr.label}
                      </span>
                      <span
                        className={
                          attr.status === 'confirmed'
                            ? 'rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700'
                            : attr.notApplicable
                              ? 'rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500'
                              : attr.mandatory || attr.importance === 'critical'
                                ? 'rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700'
                                : 'rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600'
                        }
                      >
                        {attr.notApplicable ? 'N/A' : attr.status}
                      </span>
                    </div>
                    {attr.value ? (
                      <p className="mt-1 text-xs text-slate-600" dir="auto">{attr.value}</p>
                    ) : attr.description ? (
                      <p className="mt-1 text-[11px] text-slate-400" dir="auto">{attr.description}</p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {activeSessionId ? (
            <Link
              href={`/discover/${activeSessionId}?view=brief`}
              className="flex w-full items-center justify-center rounded-xl bg-[#18442e] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#123523]"
            >
              {isAr ? 'فتح مساحة العمل الكاملة والـ Blueprint' : 'Open full workspace & Blueprint'}
            </Link>
          ) : null}
        </div>
      </aside>

      {/* Hidden file input shared by empty + active composers */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        accept=".pdf,.doc,.docx,.txt,.md,.csv,.json,.xml,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          setAttachedFile(picked);
        }}
      />

      {/* Main Pure Chat Canvas */}
      <div className="dch-main">
        <header className="dch-topbar">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              className="dch-history-trigger"
            >
              <Bars3BottomLeftIcon className="h-4 w-4 text-slate-600" />
              <span>{isAr ? 'المحادثات' : 'History'}</span>
              {sessions.length > 0 ? (
                <span className="dch-count-pill">{sessions.length}</span>
              ) : null}
            </button>

            {activeTitle ? (
              <span className="hidden max-w-[320px] truncate text-sm font-medium text-slate-700 sm:inline" dir="auto">
                {activeTitle}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            {activeSessionId ? (
              <button
                type="button"
                onClick={() => setBriefDrawerOpen((v) => !v)}
                className="dch-history-trigger"
              >
                <DocumentTextIcon className="h-4 w-4 text-emerald-700" />
                <span>{isAr ? 'الملف الحي' : 'Brief'}</span>
                {liveMetrics ? (
                  <span className="dch-count-pill">{liveMetrics.stageReadiness.coveragePercent}%</span>
                ) : null}
              </button>
            ) : (
              <Link href="/projects/new" className="dch-topbar-link">
                {manualFormLabel}
              </Link>
            )}
          </div>
        </header>

        {!hasStarted ? (
          <div className="dch-center">
            <div className="dch-hero">
              <div className="mb-4">
                <BrandLogo label="Blinkera" size="lg" showWordmark={false} />
              </div>
              <h1 className="dch-heading">
                {isAr ? 'إزاي أقدر أساعدك في مشروعك النهارده؟' : 'How can I help with your business today?'}
              </h1>
              <p className="dch-subheading">
                {isAr
                  ? 'احكيلي فكرتك أو احتياجك بكلامك إنت — هسألك الأسئلة الصح ونرتّب مشروعك سوا.'
                  : 'Tell me your idea or business need naturally — I will ask the right questions and structure your project with you.'}
              </p>
            </div>

            <form onSubmit={(e) => void handleSend(e)} className="dch-composer-form">
              <div className="dch-composer">
                {attachedFile ? (
                  <div className="mb-2 inline-flex max-w-full items-center gap-2 self-start rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700">
                    <PaperClipIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                    <span className="truncate">{attachedFile.name}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAttachedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      aria-label={isAr ? 'إزالة الملف' : 'Remove attachment'}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <XMarkIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : null}

                <textarea
                  ref={textareaRef}
                  name="ideaText"
                  rows={2}
                  dir="auto"
                  value={text}
                  onChange={(e) => handleChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    isAr
                      ? 'اكتب فكرتك أو مشكلتك هنا…'
                      : 'Describe your project idea, goal, or what you need help sourcing…'
                  }
                  className="dch-textarea"
                />
                <div className="dch-composer-bar justify-between">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label={isAr ? 'إرفاق ملف' : 'Attach document'}
                    className="dch-icon-btn"
                  >
                    <PaperClipIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="submit"
                    disabled={!canSend}
                    aria-label={isAr ? 'إرسال' : 'Send'}
                    className="dch-send-btn"
                  >
                    <ArrowUpIcon className="h-4 w-4 stroke-[2.25]" />
                  </button>
                </div>
              </div>
            </form>

            <div className="dch-suggestions" aria-label={isAr ? 'أمثلة سريعة' : 'Quick starters'}>
              {suggestions.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => handlePickSuggestion(s.prompt)}
                  className="dch-suggestion-pill"
                >
                  {s.label}
                </button>
              ))}
            </div>
            <section className="dch-mobile-guide" aria-label={isAr ? 'خطوات العمل' : 'How discovery works'}>
              <h2>{isAr ? 'من فكرتك إلى اختيار المورد' : 'From your idea to the right provider'}</h2>
              <ol>
                <li><span>1</span><div>{isAr ? 'صف احتياجك' : 'Describe your need'}</div></li>
                <li><span>2</span><div>{isAr ? 'راجع تفاصيل المشروع' : 'Review your project brief'}</div></li>
                <li><span>3</span><div>{isAr ? 'قارن عروض الموردين' : 'Compare provider proposals'}</div></li>
              </ol>
              <Link href="/providers">{isAr ? 'تصفح دليل الموردين' : 'Browse the supplier directory'}</Link>
            </section>
          </div>
        ) : (
          <div className="dch-active-wrap">
            <div ref={feedRef} onScroll={handleThreadScroll} className="dch-thread">
              <div className="dch-thread-inner">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const isLatestUser = isUser && lastUserMsg?.id === msg.id && UUID_RE.test(msg.id);
                  const isLatestAssistant =
                    !isUser &&
                    lastAssistantMsg?.id === msg.id &&
                    Boolean(lastUserMsg && UUID_RE.test(lastUserMsg.id));
                  const isEditingThis = editingMsgId === msg.id;

                  return (
                    <div
                      key={msg.id}
                      className={isUser ? 'dch-msg-row is-user' : 'dch-msg-row is-assistant'}
                    >
                      {!isUser ? (
                        <div className="dch-msg-avatar" aria-hidden="true">
                          <BrandLogo label="Blinkera" size="sm" showWordmark={false} />
                        </div>
                      ) : null}
                      <div className={isUser ? 'dch-msg-col is-user' : 'dch-msg-col is-assistant'}>
                        {isEditingThis ? (
                          <div className="w-full max-w-[540px] rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                            <textarea
                              value={editDraft}
                              onChange={(e) => setEditDraft(e.target.value)}
                              rows={3}
                              dir="auto"
                              className="w-full resize-none border-0 bg-transparent text-sm text-slate-900 focus:outline-none"
                            />
                            <div className="mt-2 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingMsgId(null)}
                                className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                              >
                                {isAr ? 'إلغاء' : 'Cancel'}
                              </button>
                              <button
                                type="button"
                                disabled={sending || !editDraft.trim()}
                                onClick={() => void handlePatchLatestTurn(msg.id, editDraft)}
                                className="rounded-lg bg-[#18442e] px-3 py-1 text-xs font-semibold text-white hover:bg-[#123523] disabled:opacity-50"
                              >
                                {isAr ? 'حفظ وإعادة إرسال' : 'Save & resend'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div
                              className={isUser ? 'dch-bubble is-user' : 'dch-bubble is-assistant'}
                              dir="auto"
                            >
                              {msg.content}
                              {msg.attachmentName ? (
                                <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-xs">
                                  <PaperClipIcon className="h-3.5 w-3.5" />
                                  <span>{msg.attachmentName}</span>
                                </div>
                              ) : null}
                            </div>

                            <div
                              className={`dch-msg-actions${isUser ? ' is-user' : ''}${isLatestAssistant ? ' is-visible' : ''}`}
                            >
                              <button
                                type="button"
                                onClick={() => handleCopyMessage(msg.id, msg.content)}
                                title={isAr ? 'نسخ' : 'Copy'}
                                aria-label={isAr ? 'نسخ الرسالة' : 'Copy message'}
                                className={`dch-msg-action-btn${copiedId === msg.id ? ' is-copied' : ''}`}
                              >
                                {copiedId === msg.id ? (
                                  <CheckIcon className="h-[15px] w-[15px]" strokeWidth={2.2} />
                                ) : (
                                  <DocumentDuplicateIcon className="h-[15px] w-[15px]" strokeWidth={1.7} />
                                )}
                              </button>

                              {!isUser ? (
                                <button
                                  type="button"
                                  onClick={() => handleSpeakMessage(msg.id, msg.content)}
                                  title={speakingId === msg.id ? (isAr ? 'إيقاف القراءة' : 'Stop reading') : (isAr ? 'قراءة صوتية' : 'Read aloud')}
                                  aria-label={isAr ? 'قراءة صوتية' : 'Read aloud'}
                                  className={`dch-msg-action-btn${speakingId === msg.id ? ' is-active' : ''}`}
                                >
                                  {speakingId === msg.id ? (
                                    <StopCircleIcon className="h-[15px] w-[15px]" strokeWidth={1.9} />
                                  ) : (
                                    <SpeakerWaveIcon className="h-[15px] w-[15px]" strokeWidth={1.7} />
                                  )}
                                </button>
                              ) : null}

                              {isLatestUser ? (
                                <button
                                  type="button"
                                  disabled={sending}
                                  onClick={() => {
                                    setEditingMsgId(msg.id);
                                    setEditDraft(msg.content);
                                  }}
                                  title={isAr ? 'تعديل' : 'Edit'}
                                  aria-label={isAr ? 'تعديل الرسالة' : 'Edit message'}
                                  className="dch-msg-action-btn"
                                >
                                  <PencilIcon className="h-[15px] w-[15px]" strokeWidth={1.7} />
                                </button>
                              ) : null}

                              {isLatestAssistant && lastUserMsg ? (
                                <button
                                  type="button"
                                  disabled={sending}
                                  onClick={() => void handlePatchLatestTurn(lastUserMsg.id, lastUserMsg.content)}
                                  title={isAr ? 'إعادة توليد الرد' : 'Regenerate'}
                                  aria-label={isAr ? 'إعادة توليد الرد' : 'Regenerate'}
                                  className="dch-msg-action-btn"
                                >
                                  <ArrowPathIcon className="h-[15px] w-[15px]" strokeWidth={1.7} />
                                </button>
                              ) : null}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}

                {sending ? (
                  <div className="dch-msg-row is-assistant">
                    <div className="dch-msg-avatar" aria-hidden="true">
                      <BrandLogo label="Blinkera" size="sm" showWordmark={false} />
                    </div>
                    <div className="dch-typing" aria-label={isAr ? 'جاري الكتابة' : 'Thinking'}>
                      <span />
                      <span />
                      <span />
                    </div>
                  </div>
                ) : null}

                {chatError ? (
                  <ToastMessage kind="error" message={chatError} />
                ) : null}
              </div>
            </div>

            <div className="dch-dock">
              {showScrollBottom ? (
                <button
                  type="button"
                  onClick={scrollToBottom}
                  aria-label={isAr ? 'النزول لآخر المحادثة' : 'Scroll to bottom'}
                  className="dch-scroll-bottom-btn"
                >
                  <ArrowDownIcon className="h-4 w-4" strokeWidth={2} />
                </button>
              ) : null}
              {readyToProceed && activeSessionId ? (
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#cfe7d8] bg-[#eff7f2] px-4 py-3">
                  <div className="min-w-0">
                    <p className="m-0 text-sm font-semibold text-[#154d2e]">
                      {isAr ? 'ملف مشروعك جاهز للمراجعة' : 'Your project brief is ready for review'}
                    </p>
                    <p className="m-0 mt-0.5 text-xs text-[#2d6245]">
                      {isAr
                        ? 'تقدر تراجع كل التفاصيل وتعدّلها أو تعتمدها لإنشاء المشروع، أو تكمل كلامك هنا.'
                        : 'Review, edit, or confirm your structured brief to create your project — or keep chatting.'}
                    </p>
                  </div>
                  <Link
                    href={`/discover/${activeSessionId}?view=brief`}
                    className="inline-flex shrink-0 items-center rounded-xl bg-[#18442e] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#123523]"
                  >
                    {isAr ? 'مراجعة ملف المشروع' : 'Review project brief'}
                  </Link>
                </div>
              ) : null}
              <form onSubmit={(e) => void handleSend(e)} className="dch-composer-form">
                <div className="dch-composer is-inline">
                  {attachedFile ? (
                    <div className="mb-1.5 inline-flex max-w-full items-center gap-2 self-start rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700">
                      <PaperClipIcon className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      <span className="truncate">{attachedFile.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachedFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                        aria-label={isAr ? 'إزالة الملف' : 'Remove attachment'}
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <XMarkIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}

                  <div className="dch-composer-inline-row">
                    <div className="relative shrink-0" ref={plusMenuRef}>
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => setPlusMenuOpen((v) => !v)}
                        aria-label={isAr ? 'إضافة ومرفقات' : 'Add attachments or tools'}
                        aria-expanded={plusMenuOpen}
                        className={`dch-plus-circle${plusMenuOpen ? ' is-open' : ''}`}
                      >
                        <PlusIcon className="h-[18px] w-[18px]" strokeWidth={2} />
                      </button>

                      {plusMenuOpen ? (
                        <div className="dch-plus-popover" role="menu">
                          <button
                            type="button"
                            role="menuitem"
                            className="dch-plus-item"
                            onClick={() => {
                              setPlusMenuOpen(false);
                              fileInputRef.current?.click();
                            }}
                          >
                            <PaperClipIcon className="h-4 w-4 shrink-0 text-slate-500" />
                            <div className="min-w-0 text-start">
                              <div className="text-[13px] font-medium text-slate-800">
                                {isAr ? 'إرفاق ملف أو مستند' : 'Upload file or document'}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {isAr ? 'PDF، DOCX، TXT، CSV أو صور (حتى 10 MB)' : 'PDF, DOCX, TXT, CSV, or images (up to 10 MB)'}
                              </div>
                            </div>
                          </button>

                          {liveBrief ? (
                            <button
                              type="button"
                              role="menuitem"
                              className="dch-plus-item"
                              onClick={() => {
                                setPlusMenuOpen(false);
                                setBriefDrawerOpen(true);
                              }}
                            >
                              <DocumentTextIcon className="h-4 w-4 shrink-0 text-[#18442e]" />
                              <div className="min-w-0 text-start">
                                <div className="text-[13px] font-medium text-slate-800">
                                  {isAr ? 'عرض ملف المشروع المباشر' : 'View live project brief'}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {isAr ? 'المعايير الديناميكية وحالة الجاهزية' : 'Dynamic criteria & readiness status'}
                                </div>
                              </div>
                            </button>
                          ) : null}

                          {activeSessionId ? (
                            <Link
                              href={`/discover/${activeSessionId}?view=brief`}
                              role="menuitem"
                              className="dch-plus-item"
                              onClick={() => setPlusMenuOpen(false)}
                            >
                              <ArrowTopRightOnSquareIcon className="h-4 w-4 shrink-0 text-slate-500" />
                              <div className="min-w-0 text-start">
                                <div className="text-[13px] font-medium text-slate-800">
                                  {isAr ? 'فتح مساحة العمل والـ Blueprint' : 'Open full workspace & Blueprint'}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {isAr ? 'مراجعة التفاصيل الكاملة وإنشاء المشروع' : 'Review structured brief & create project'}
                                </div>
                              </div>
                            </Link>
                          ) : null}
                        </div>
                      ) : null}
                    </div>

                    <textarea
                      ref={textareaRef}
                      rows={1}
                      dir="auto"
                      value={text}
                      disabled={sending}
                      onChange={(e) => handleChange(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={isAr ? 'اسأل بلينكيرا…' : 'Ask Blinkera…'}
                      className="dch-textarea is-inline"
                    />

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={sending}
                        onClick={handleToggleDictation}
                        title={isListening ? (isAr ? 'إيقاف التسجيل' : 'Stop dictation') : (isAr ? 'إملاء صوتي' : 'Voice dictation')}
                        aria-label={isAr ? 'إملاء صوتي' : 'Voice dictation'}
                        className={`dch-mic-circle${isListening ? ' is-listening' : ''}`}
                      >
                        <MicrophoneIcon className="h-[18px] w-[18px]" strokeWidth={1.8} />
                      </button>

                      <button
                        type="submit"
                        disabled={!canSend}
                        aria-label={isAr ? 'إرسال' : 'Send'}
                        className="dch-send-btn"
                      >
                        {sending ? (
                          <span className="dch-spinner" aria-hidden="true" />
                        ) : (
                          <ArrowUpIcon className="h-4 w-4 stroke-[2.25]" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
