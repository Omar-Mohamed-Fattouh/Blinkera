'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';
import {
  ArchiveBoxIcon,
  ArrowDownIcon,
  ArrowDownTrayIcon,
  ArrowLeftIcon,
  ArrowUturnLeftIcon,
  ArrowUturnRightIcon,
  BellSlashIcon,
  BoltIcon,
  BookmarkIcon,
  BriefcaseIcon,
  CheckBadgeIcon,
  CheckCircleIcon,
  CheckIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
  ChevronDownIcon,
  ClipboardDocumentIcon,
  DocumentTextIcon,
  EllipsisVerticalIcon,
  FaceSmileIcon,
  InformationCircleIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  MicrophoneIcon,
  PaperAirplaneIcon,
  PaperClipIcon,
  PencilIcon,
  PhotoIcon,
  PlusIcon,
  SparklesIcon,
  StarIcon,
  StopIcon,
  TrashIcon,
  XMarkIcon
} from '@heroicons/react/24/outline';
import { StarIcon as StarIconSolid } from '@heroicons/react/24/solid';
import type {
  MessagingInboxItem,
  MessagingThreadMessage,
  MessagingThreadPayload
} from '@blinkera/database/conversations';
import { Link, useRouter } from '@/i18n/navigation';
import { VoiceNotePlayer } from './VoiceNotePlayer';
import { useMessagingDesktopDrawer, useMessagingDialog } from './useMessagingDialog';
import { showToast as notify, ToastMessage } from '@/components/ToastMessage';
import { playMessagePing } from './chat-sound';

type OrgOption = { id: string; name: string; kind: string };
type InboxFilter = 'all' | 'unread' | 'pinned' | 'archived' | 'buyer' | 'provider' | 'both';

type ChatAudience = 'buyer' | 'provider' | 'both' | 'internal' | 'unknown';

function conversationAudience(c: { audience?: ChatAudience; type: string }): ChatAudience {
  if (c.audience) return c.audience;
  if (c.type === 'PROJECT_BUYER_OPERATIONS') return 'buyer';
  if (c.type === 'PROJECT_PROVIDER_OPERATIONS') return 'provider';
  if (c.type === 'BUYER_PROVIDER_TRANSACTION') return 'both';
  if (c.type === 'INTERNAL_OPERATIONS') return 'internal';
  return 'unknown';
}

function AudienceBadge({ audience, isAr }: { audience: ChatAudience; isAr: boolean }) {
  const labels: Record<ChatAudience, [string, string, string]> = {
    buyer: ['مشتري', 'Buyer', 'bg-sky-50 text-sky-800 border-sky-200'],
    provider: ['مورد', 'Provider', 'bg-violet-50 text-violet-800 border-violet-200'],
    both: ['مشتري ومورد', 'Buyer & provider', 'bg-emerald-50 text-emerald-800 border-emerald-200'],
    internal: ['داخلي', 'Internal', 'bg-amber-50 text-amber-800 border-amber-200'],
    unknown: ['', '', '']
  };
  const [ar, en, color] = labels[audience];
  if (audience === 'unknown') return null;
  return (
    <span data-conversation-audience={audience} className={`inline-flex shrink-0 rounded-full border px-1.5 py-0.5 text-[10.5px] font-semibold leading-none ${color}`}>
      {isAr ? ar : en}
    </span>
  );
}
function emojiGroupLabel(group: { id: string; label: string }, isAr: boolean): string {
  if (!isAr) return group.label;
  const labels: Record<string, string> = {
    smileys: 'الوجوه والأشخاص',
    gestures: 'الإيماءات',
    symbols: 'القلوب والرموز'
  };
  return labels[group.id] ?? group.label;
}

function chatScrollBehavior(): ScrollBehavior {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 'auto'
    : 'smooth';
}

type DrawerTab = 'overview' | 'media' | 'pinned';

const QUICK_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const REACTION_EMOJI_GROUPS: Array<{
  id: string;
  label: string;
  icon: string;
  items: Array<{ emoji: string; keywords: string }>;
}> = [
  {
    id: 'smileys',
    label: 'Smileys & People',
    icon: '😀',
    items: [
      { emoji: '😀', keywords: 'grin happy smile' },
      { emoji: '😃', keywords: 'smile happy joy' },
      { emoji: '😄', keywords: 'laugh happy smile' },
      { emoji: '😁', keywords: 'grin beam' },
      { emoji: '😆', keywords: 'laugh haha' },
      { emoji: '🥹', keywords: 'tears touched' },
      { emoji: '😅', keywords: 'sweat relief' },
      { emoji: '😂', keywords: 'lol tears joy laugh' },
      { emoji: '🤣', keywords: 'rofl laugh' },
      { emoji: '😊', keywords: 'blush warm smile' },
      { emoji: '😇', keywords: 'angel halo' },
      { emoji: '🙂', keywords: 'slight smile' },
      { emoji: '😉', keywords: 'wink' },
      { emoji: '😌', keywords: 'relieved calm' },
      { emoji: '😍', keywords: 'love heart eyes' },
      { emoji: '🥰', keywords: 'love hearts' },
      { emoji: '😘', keywords: 'kiss' },
      { emoji: '😋', keywords: 'yum delicious' },
      { emoji: '😎', keywords: 'cool sunglasses' },
      { emoji: '🤩', keywords: 'star struck wow' },
      { emoji: '🥳', keywords: 'party celebrate' },
      { emoji: '🤔', keywords: 'think hmm' },
      { emoji: '😮', keywords: 'wow surprised' },
      { emoji: '😢', keywords: 'cry sad tear' }
    ]
  },
  {
    id: 'gestures',
    label: 'Gestures',
    icon: '👍',
    items: [
      { emoji: '👍', keywords: 'thumbs up ok yes' },
      { emoji: '👎', keywords: 'thumbs down no' },
      { emoji: '👏', keywords: 'clap bravo' },
      { emoji: '🙌', keywords: 'hooray hands' },
      { emoji: '🤝', keywords: 'handshake deal agree' },
      { emoji: '🙏', keywords: 'thanks please pray' },
      { emoji: '👌', keywords: 'ok perfect' },
      { emoji: '✌️', keywords: 'peace victory' },
      { emoji: '🤞', keywords: 'fingers crossed luck' },
      { emoji: '💪', keywords: 'strong muscle' },
      { emoji: '👋', keywords: 'wave hello hi' },
      { emoji: '🫡', keywords: 'salute respect' }
    ]
  },
  {
    id: 'symbols',
    label: 'Hearts & Symbols',
    icon: '❤️',
    items: [
      { emoji: '❤️', keywords: 'heart love red' },
      { emoji: '💚', keywords: 'green heart blinkera' },
      { emoji: '🔥', keywords: 'fire hot lit' },
      { emoji: '✨', keywords: 'sparkles magic' },
      { emoji: '🎉', keywords: 'tada party celebrate' },
      { emoji: '💯', keywords: '100 perfect' },
      { emoji: '✅', keywords: 'check done approved' },
      { emoji: '⭐', keywords: 'star favorite' },
      { emoji: '🚀', keywords: 'rocket launch fast' },
      { emoji: '💡', keywords: 'idea bulb' },
      { emoji: '📌', keywords: 'pin' },
      { emoji: '⚡', keywords: 'zap fast' }
    ]
  }
];
const EMOJI_PICKER = [
  '👍', '👏', '🙏', '🤝', '✅', '🔥', '🎉', '💡', '📄', '📎',
  '💰', '📦', '🚀', '⏰', '✨', '😊', '👌', '❤️', '💬', '📊'
];

function quickTemplates(isAr: boolean, isStaff: boolean): Array<{ slash: string; title: string; body: string }> {
  if (isStaff) {
    return isAr
      ? [
          {
            slash: '/welcome',
            title: 'ترحيب ومتابعة',
            body: 'أهلاً بك! استلمنا طلبك وجاري المراجعة من فريق عمليات Blinkera. هل في أي تفاصيل إضافية حابب تضيفها؟'
          },
          {
            slash: '/fee',
            title: 'تأكيد رسوم الخدمة',
            body: 'تم استلام رسوم الخدمة بنجاح، ومشروعك الآن في مرحلة المراجعة والترشيح للموردين المعتمدين.'
          },
          {
            slash: '/docs',
            title: 'طلب مستندات',
            body: 'محتاجين منك ترفق لنا المواصفات الفنية أو قائمة الكميات هنا عشان نقدر نحضر أفضل عروض أسعار.'
          },
          {
            slash: '/resolved',
            title: 'إغلاق الاستفسار',
            body: 'سعداء بمساعدتك! لو احتجت أي شيء تاني في أي وقت ابعتلنا هنا مباشرة.'
          }
        ]
      : [
          {
            slash: '/welcome',
            title: 'Welcome & follow-up',
            body: 'Hi there! Blinkera Operations has received your update and is reviewing it now. Let us know if you want to add any extra details.'
          },
          {
            slash: '/fee',
            title: 'Service fee confirmed',
            body: 'Your buyer service fee has been confirmed and your project is moving forward to vetted provider matching.'
          },
          {
            slash: '/docs',
            title: 'Request specifications',
            body: 'Could you please attach the technical specs or bill of quantities directly in this chat so we can prepare accurate proposals?'
          },
          {
            slash: '/resolved',
            title: 'Wrap up thread',
            body: 'Glad we could help! Feel free to message us here anytime if anything else comes up.'
          }
        ];
  }
  return isAr
    ? [
        {
          slash: '/status',
          title: 'استفسار عن الحالة',
          body: 'أهلاً فريق Blinkera، ممكن تحديث سريع بخصوص حالة المشروع والخطوة القادمة؟'
        },
        {
          slash: '/call',
          title: 'طلب مكالمة سريعة',
          body: 'هل ممكن نرتب مكالمة سريعة لمناقشة التفاصيل والمواعيد؟'
        },
        {
          slash: '/files',
          title: 'إرفاق ملفات',
          body: 'أرفقت لكم الملفات والتفاصيل المطلوبة للمراجعة.'
        }
      ]
    : [
        {
          slash: '/status',
          title: 'Ask for status update',
          body: 'Hi Blinkera team, could you share a quick status update and our next milestone?'
        },
        {
          slash: '/call',
          title: 'Request kickoff call',
          body: 'Could we schedule a short call to align on requirements and timeline?'
        },
        {
          slash: '/files',
          title: 'Shared supporting files',
          body: 'I have attached the supporting files and specifications for your review.'
        }
      ];
}

function formatTime(iso: string | null, locale: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleTimeString(locale === 'ar' ? 'ar-EG' : 'en-US', {
    hour: 'numeric',
    minute: '2-digit'
  });
}

function formatListDate(iso: string | null, locale: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return formatTime(iso, locale);
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return locale === 'ar' ? 'أمس' : 'Yesterday';
  return d.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
    month: 'short',
    day: 'numeric'
  });
}

function formatLastSeen(iso: string | null, locale: string): string {
  if (!iso) return locale === 'ar' ? 'غير متصل' : 'Offline';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return locale === 'ar' ? 'آخر ظهور الآن' : 'Last seen just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return locale === 'ar' ? `آخر ظهور منذ ${diffMin} د` : `Last seen ${diffMin}m ago`;
  }
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) {
    return locale === 'ar' ? `آخر ظهور منذ ${diffH} س` : `Last seen ${diffH}h ago`;
  }
  return locale === 'ar'
    ? `آخر ظهور ${formatListDate(iso, locale)}`
    : `Last seen ${formatListDate(iso, locale)}`;
}

function formatDayLabel(iso: string, locale: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return locale === 'ar' ? 'اليوم' : 'Today';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return locale === 'ar' ? 'أمس' : 'Yesterday';
  return d.toLocaleDateString(locale === 'ar' ? 'ar-EG' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function initialsOf(name: string | null | undefined): string {
  const cleaned = (name ?? 'B').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  return cleaned.slice(0, 2).toUpperCase() || 'B';
}

function highlightMatch(text: string, query: string): React.ReactNode {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, i) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={i} className="rounded bg-amber-200/90 px-0.5 text-slate-900">
        {part}
      </mark>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

function DoubleCheck({ read, isAr }: { read: boolean; isAr: boolean }) {
  return (
    <span
      title={read ? (isAr ? 'تمت القراءة' : 'Seen') : (isAr ? 'تم التسليم' : 'Delivered')}
      className={`inline-flex items-center transition-colors duration-200 ${
        read ? 'text-sky-300' : 'text-emerald-100/70'
      }`}
    >
      <CheckIcon className="h-3.5 w-3.5 -me-2 stroke-[2.2]" />
      <CheckIcon className="h-3.5 w-3.5 stroke-[2.2]" />
    </span>
  );
}

function fileBadgeInfo(fileName: string): { ext: string; cls: string } {
  const raw = fileName.split('.').pop()?.toUpperCase().slice(0, 4) || 'FILE';
  if (raw === 'PDF') return { ext: 'PDF', cls: 'bg-rose-500/15 text-rose-600 border-rose-500/20' };
  if (raw === 'DOC' || raw === 'DOCX') return { ext: raw, cls: 'bg-sky-500/15 text-sky-600 border-sky-500/20' };
  if (raw === 'XLS' || raw === 'XLSX' || raw === 'CSV') return { ext: raw, cls: 'bg-emerald-500/15 text-emerald-700 border-emerald-500/20' };
  if (raw === 'ZIP' || raw === 'RAR') return { ext: raw, cls: 'bg-amber-500/15 text-amber-700 border-amber-500/20' };
  return { ext: raw, cls: 'bg-slate-500/15 text-slate-600 border-slate-500/20' };
}

const ARABIC_STATUSES: Record<string, string> = {
  open: 'مفتوحة',
  locked: 'مقفلة',
  read_only: 'للقراءة فقط',
  archived: 'مؤرشفة',
  closed: 'مغلقة',
  draft: 'مسودة',
  submitted: 'مُرسل',
  under_review: 'قيد المراجعة',
  shortlisted: 'في القائمة المختصرة',
  rejected: 'مرفوض',
  withdrawn: 'مسحوب',
  accepted: 'مقبول',
  expired: 'منتهي الصلاحية',
  pending_review: 'بانتظار المراجعة',
  recorded: 'مسجّل',
  cancelled: 'ملغى',
  required: 'مطلوبة',
  paid: 'مدفوعة',
  pending: 'قيد الانتظار',
  failed: 'فشل',
  refunded: 'مستردة',
  not_required_legacy: 'غير مطلوبة',
  waived: 'معفاة'
};

function humanStatusLabel(raw: string, isAr = false): string {
  if (isAr && ARABIC_STATUSES[raw]) return ARABIC_STATUSES[raw];
  return raw
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function PinIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
    </svg>
  );
}

function ContactAvatar({
  isBlinkera,
  name,
  avatarUrl,
  size = 'md',
  online,
  isAr = false
}: {
  isBlinkera: boolean;
  name: string | null | undefined;
  avatarUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
  online?: boolean;
  isAr?: boolean;
}) {
  const dim =
    size === 'sm' ? 'h-8 w-8 text-[11px]' : size === 'lg' ? 'h-16 w-16 text-xl' : 'h-10 w-10 text-[13px]';
  const dotDim = size === 'sm' ? 'h-2.5 w-2.5' : 'h-3 w-3';

  return (
    <div className={`relative shrink-0 ${dim}`}>
      {isBlinkera ? (
        <div
          className={`${dim} rounded-full bg-white border border-emerald-900/15 shadow-xs flex items-center justify-center overflow-hidden p-1.5`}
        >
          <img
            src="/brand/blinkera-mark.png"
            alt="Blinkera"
            className="h-full w-full object-contain"
          />
        </div>
      ) : avatarUrl ? (
        <img
          src={avatarUrl}
          alt={name ?? (isAr ? 'جهة اتصال' : 'Contact')}
          className={`${dim} rounded-full object-cover border border-slate-200 bg-slate-100`}
        />
      ) : (
        <div
          className={`${dim} rounded-full bg-[#18442e] text-white font-semibold flex items-center justify-center`}
        >
          {initialsOf(name)}
        </div>
      )}
      {online ? (
        <span
          className={`absolute bottom-0 end-0 ${dotDim} rounded-full bg-emerald-500 ring-2 ring-white`}
          title={isAr ? 'متصل الآن' : 'Online'}
        />
      ) : null}
    </div>
  );
}

export function WhatsAppInbox({
  locale,
  currentUserId,
  isStaff,
  initialConversations,
  initialActiveId,
  initialThread,
  organizations
}: {
  locale: string;
  currentUserId: string;
  isStaff: boolean;
  initialConversations: MessagingInboxItem[];
  initialActiveId: string | null;
  initialThread: MessagingThreadPayload | null;
  organizations: OrgOption[];
}) {
  const router = useRouter();
  const isAr = locale === 'ar';

  const [conversations, setConversations] = useState<MessagingInboxItem[]>(initialConversations);
  const [activeId, setActiveId] = useState<string | null>(initialActiveId);
  const [thread, setThread] = useState<MessagingThreadPayload | null>(initialThread);
  const [loadingThread, setLoadingThread] = useState(false);

  // Collapsible chat sidebar (Full 340px vs Slim 72px Avatar Rail)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Filters & search
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('all');
  const [search, setSearch] = useState('');
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [openRowMenuId, setOpenRowMenuId] = useState<string | null>(null);

  // WhatsApp-style floating context menu (emoji bar + vertical menu)
  const [contextMenu, setContextMenu] = useState<{
    msg: MessagingThreadMessage;
    x: number;
    y: number;
    isMine: boolean;
    mode: 'menu' | 'react';
    showMoreEmojis?: boolean;
    emojiSearch?: string;
    emojiCat?: string;
  } | null>(null);

  // Multi-select messages mode
  const [selectMode, setSelectMode] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState<Set<string>>(new Set());

  // Composer state
  const [draft, setDraft] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<MessagingThreadMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<MessagingThreadMessage | null>(null);
  const [internalMode, setInternalMode] = useState(false);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Voice Note recording
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const messagingMountedRef = useRef(false);

  // Live typing & instant presence map from SSE
  const [liveTypingMap, setLiveTypingMap] = useState<Record<string, string[]>>({});
  const [liveOnlineIds, setLiveOnlineIds] = useState<Set<string>>(new Set());
  const [liveLastSeenMap, setLiveLastSeenMap] = useState<Record<string, string>>({});
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTypingSentRef = useRef<number>(0);

  // AI Assist
  const [showAiMenu, setShowAiMenu] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSummary, setAiSummary] = useState<{ source: string; text: string } | null>(null);

  // Drawers & Modals
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('overview');
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [forwardingMsg, setForwardingMsg] = useState<MessagingThreadMessage | null>(null);
  const [pinnedIdx, setPinnedIdx] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(initialActiveId));

  // New conversation modal
  const [showNewModal, setShowNewModal] = useState(false);
  const [newOrgId, setNewOrgId] = useState(organizations[0]?.id ?? '');
  const [newSubject, setNewSubject] = useState('');
  const [newInitialMessage, setNewInitialMessage] = useState('');
  const [creating, setCreating] = useState(false);

  const inboxRootRef = useRef<HTMLDivElement | null>(null);
  const newConversationId = useId();
  const desktopDrawer = useMessagingDesktopDrawer();
  const drawerModal = drawerOpen && Boolean(thread?.conversation) && !desktopDrawer;
  const drawerRef = useMessagingDialog<HTMLElement>(drawerModal, () => setDrawerOpen(false), inboxRootRef);
  const lightboxRef = useMessagingDialog<HTMLDivElement>(Boolean(lightboxUrl), () => setLightboxUrl(null), inboxRootRef);
  const forwardRef = useMessagingDialog<HTMLDivElement>(Boolean(forwardingMsg), () => setForwardingMsg(null), inboxRootRef);
  const newConversationRef = useMessagingDialog<HTMLFormElement>(showNewModal, () => setShowNewModal(false), inboxRootRef);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const activeIdRef = useRef<string | null>(activeId);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  const templateAudience = thread ? conversationAudience(thread.conversation) : 'unknown';
  const templates = useMemo(() => {
    const base = quickTemplates(isAr, isStaff);
    if (isStaff && templateAudience === 'provider') {
      return base.filter((t) => t.slash !== '/fee').map((t) => {
        if (t.slash === '/welcome') return {
          ...t,
          body: isAr
            ? 'أهلاً بك! استلمنا رسالتك بخصوص حسابك كمورد. هل تحتاج مساعدة في ملفك أو التوثيق أو الفرص المتاحة؟'
            : 'Hello! We received your message about your provider account. Do you need help with your profile, verification, or available opportunities?'
        };
        if (t.slash === '/docs') return {
          ...t,
          title: isAr ? 'طلب مستندات المورد' : 'Request provider documents',
          body: isAr
            ? 'يرجى إرفاق مستندات التوثيق أو تفاصيل أعمالك السابقة وطاقتك المتاحة لمراجعتها.'
            : 'Please attach your verification documents, previous work details, or available capacity for review.'
        };
        return t;
      });
    }
    if (isStaff && templateAudience !== 'buyer') {
      return base.filter((t) => t.slash !== '/fee');
    }
    if (!isStaff && templateAudience === 'both') {
      return base.map((t) => t.slash === '/status' ? {
        ...t,
        body: isAr
          ? 'أهلاً، ممكن تحديث بخصوص حالة الاتفاق والخطوة القادمة في التنفيذ؟'
          : 'Hello, could you share an update on our agreement and the next step?'
      } : t);
    }
    if (!isStaff && templateAudience === 'provider') {
      return base.map((t) => t.slash === '/status' ? {
        ...t,
        body: isAr
          ? 'أهلاً فريق Blinkera، ممكن تحديث بخصوص توثيق حسابي أو عروضي المقدمة؟'
          : 'Hello Blinkera team, could you update me on my verification or submitted proposals?'
      } : t);
    }
    return base;
  }, [isAr, isStaff, templateAudience]);

  const showToast = useCallback((msg: string) => {
    notify(msg, 'success', isAr ? 'ar' : 'en', { duration: 2500 });
  }, [isAr]);

  const scrollToBottom = useCallback((smooth = true) => {
    messagesEndRef.current?.scrollIntoView({ behavior: smooth ? chatScrollBehavior() : 'auto' });
  }, []);

  // Auto-grow composer textarea cleanly (single line 24px -> max 120px)
  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = '24px';
    el.style.height = `${Math.min(120, Math.max(24, el.scrollHeight))}px`;
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [draft, resizeTextarea]);

  // Close context menu on outside click or Escape
  useEffect(() => {
    if (!contextMenu && !openRowMenuId) return;
    const onDown = () => {
      setContextMenu(null);
      setOpenRowMenuId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
        setOpenRowMenuId(null);
      }
    };
    window.addEventListener('click', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [contextMenu, openRowMenuId]);

  const refreshInbox = useCallback(async () => {
    try {
      const res = await fetch('/api/messages', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { conversations?: MessagingInboxItem[] };
      if (Array.isArray(data.conversations)) {
        setConversations(data.conversations);
      }
    } catch {
      // transient network failure
    }
  }, []);

  const pendingThreadLoadsRef = useRef(new Map<string, Promise<void>>());
  const queuedThreadReloadsRef = useRef(new Set<string>());
  const threadRequestSeqRef = useRef(0);
  const loadThread = useCallback(
    async (convId: string, silent = false): Promise<void> => {
      // Coalesce background refreshes so slow requests do not accumulate.
      const pending = pendingThreadLoadsRef.current.get(convId);
      if (silent && pending) {
        queuedThreadReloadsRef.current.add(convId);
        return pending;
      }
      if (!silent) setLoadingThread(true);
      const requestSeq = ++threadRequestSeqRef.current;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 20_000);
      const isCurrent = () =>
        activeIdRef.current === convId && threadRequestSeqRef.current === requestSeq;

      const request = (async () => {
        try {
          const res = await fetch(`/api/messages/${encodeURIComponent(convId)}`, {
            cache: 'no-store',
            signal: controller.signal
          });
          if (!res.ok) {
            const err = (await res.json().catch(() => ({}))) as { error?: string; reason?: string };
            if (isCurrent()) {
              setErrorMsg(
                err.reason ??
                  err.error ??
                  (isAr ? 'تعذر تحميل المحادثة.' : 'Could not load conversation.')
              );
            }
            return;
          }
          const data = (await res.json()) as MessagingThreadPayload;
          if (!isCurrent()) return;
          setThread(data);
          setErrorMsg(null);
          setConversations((prev) => {
            const hadUnread = prev.some((c) => c.id === convId && c.unreadCount > 0);
            if (hadUnread) router.refresh();
            return prev.map((c) =>
              c.id === convId ? { ...c, unreadCount: 0, markedUnread: false } : c
            );
          });
        } catch {
          if (isCurrent()) {
            setErrorMsg(
              isAr
                ? 'تعذر تحديث المحادثة. تحقق من الاتصال، وستتم إعادة المحاولة تلقائياً.'
                : 'Could not update this conversation. Check your connection; the chat will retry automatically.'
            );
          }
        } finally {
          clearTimeout(timeout);
          if (isCurrent()) setLoadingThread(false);
        }
      })();

      pendingThreadLoadsRef.current.set(convId, request);
      try {
        await request;
      } finally {
        if (pendingThreadLoadsRef.current.get(convId) === request) {
          pendingThreadLoadsRef.current.delete(convId);
          if (queuedThreadReloadsRef.current.delete(convId) && activeIdRef.current === convId) {
            // Fetch again if an update arrived while the previous request was in flight.
            void reloadQueuedThreadRef.current?.(convId);
          }
        }
      }
    },
    [router, isAr]
  );
  const reloadQueuedThreadRef = useRef<((convId: string) => Promise<void>) | null>(null);
  useEffect(() => {
    reloadQueuedThreadRef.current = (convId: string) => loadThread(convId, true);
    return () => {
      reloadQueuedThreadRef.current = null;
    };
  }, [loadThread]);

  // Real-time SSE: instant messages, instant blue Seen (✓✓), instant Online/Offline, instant Typing
  useEffect(() => {
    let es: EventSource | null = null;
    try {
      es = new EventSource('/api/realtime/stream');

      es.addEventListener('connected', (evt) => {
        try {
          const data = JSON.parse((evt as MessageEvent<string>).data) as {
            onlineUserIds?: string[];
          };
          if (Array.isArray(data.onlineUserIds)) {
            setLiveOnlineIds(new Set(data.onlineUserIds));
          }
        } catch {
          // ignore
        }
      });

      es.addEventListener('realtime', (evt) => {
        try {
          const data = JSON.parse((evt as MessageEvent<string>).data) as {
            type: string;
            conversationId?: string;
            actorUserId?: string;
            readerUserId?: string;
            userId?: string;
            userName?: string;
            isTyping?: boolean;
            online?: boolean;
            lastSeenAt?: string;
          };

          if (data.type === 'presence:updated' && data.userId) {
            const uid = data.userId;
            setLiveOnlineIds((prev) => {
              const next = new Set(prev);
              if (data.online) next.add(uid);
              else next.delete(uid);
              return next;
            });
            if (data.lastSeenAt) {
              setLiveLastSeenMap((prev) => ({ ...prev, [uid]: data.lastSeenAt! }));
            }
            return;
          }

          if (data.type === 'typing:updated' && data.conversationId && data.userName) {
            const cid = data.conversationId;
            const uname = data.userName;
            setLiveTypingMap((prev) => {
              const cur = prev[cid] ?? [];
              const next = data.isTyping
                ? Array.from(new Set([...cur, uname]))
                : cur.filter((n) => n !== uname);
              return { ...prev, [cid]: next };
            });
            return;
          }

          // Instant blue Seen (✓✓) update in <100ms!
          if (data.type === 'message:read' && data.conversationId) {
            if (data.conversationId === activeIdRef.current) {
              setThread((prev) => {
                if (!prev || prev.conversation.id !== data.conversationId) return prev;
                return {
                  ...prev,
                  messages: prev.messages.map((m) =>
                    m.authorUserId === currentUserId
                      ? { ...m, readCount: Math.max(2, m.readCount) }
                      : m
                  )
                };
              });
            }
            return;
          }

          if (
            data.type === 'message:created' ||
            data.type === 'message:updated' ||
            data.type === 'message:deleted' ||
            data.type === 'message:reaction'
          ) {
            void refreshInbox();
            if (data.conversationId && data.conversationId === activeIdRef.current) {
              // Loading thread marks it read immediately & broadcasts message:read back to sender!
              void loadThread(data.conversationId, true);
            }
            if (data.type === 'message:created' && data.actorUserId !== currentUserId) {
              playMessagePing();
              router.refresh();
            }
          }
        } catch {
          // ignore malformed SSE
        }
      });
    } catch {
      // EventSource unsupported
    }

    // Immediate presence touch + 15s safety sync
    void fetch('/api/messages/presence', { method: 'POST' }).catch(() => {});
    const interval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void refreshInbox();
      if (activeIdRef.current) void loadThread(activeIdRef.current, true);
    }, 15_000);

    const onOnline = () => {
      void refreshInbox();
      if (activeIdRef.current) void loadThread(activeIdRef.current, true);
    };
    window.addEventListener('online', onOnline);

    return () => {
      es?.close();
      clearInterval(interval);
      window.removeEventListener('online', onOnline);
    };
  }, [currentUserId, loadThread, refreshInbox, router]);

  useEffect(() => {
    scrollToBottom(false);
  }, [activeId, scrollToBottom]);

  useEffect(() => {
    scrollToBottom(true);
  }, [thread?.messages.length, scrollToBottom]);

  function notifyTyping(isTyping: boolean) {
    if (!activeId) return;
    const now = Date.now();
    if (isTyping && now - lastTypingSentRef.current < 1800) return;
    lastTypingSentRef.current = now;
    void fetch('/api/messages/presence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: activeId, isTyping })
    }).catch(() => {});
  }

  function handleDraftChange(val: string) {
    setDraft(val);
    if (val === '/') {
      setShowTemplates(true);
    } else if (!val.startsWith('/')) {
      setShowTemplates(false);
    }
    if (val.trim()) {
      notifyTyping(true);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => notifyTyping(false), 2800);
    } else {
      notifyTyping(false);
    }
  }

  function selectConversation(convId: string) {
    activeIdRef.current = convId;
    setActiveId(convId);
    setMobileShowThread(true);
    setShowThreadSearch(false);
    setThreadSearch('');
    setReplyingTo(null);
    setEditingMsg(null);
    setAiSummary(null);
    setPinnedIdx(0);
    setOpenRowMenuId(null);
    setContextMenu(null);
    setSelectMode(false);
    setSelectedMsgIds(new Set());
    void loadThread(convId);
  }

  function jumpToMessage(messageId: string) {
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: chatScrollBehavior(), block: 'center' });
      setHighlightedMsgId(messageId);
      setTimeout(() => setHighlightedMsgId((cur) => (cur === messageId ? null : cur)), 1800);
    }
  }

  function openBubbleContextMenu(
    e: React.MouseEvent,
    msg: MessagingThreadMessage,
    isMine: boolean,
    mode: 'menu' | 'react' = 'menu'
  ) {
    e.preventDefault();
    e.stopPropagation();
    const menuW = mode === 'react' ? 280 : 250;
    const menuH = mode === 'react' ? 80 : 390;
    const x = Math.min(window.innerWidth - menuW - 12, Math.max(12, e.clientX - (isMine ? menuW - 30 : 20)));
    const y = Math.min(window.innerHeight - menuH - 12, Math.max(12, e.clientY - (mode === 'react' ? 56 : 40)));
    setContextMenu({ msg, x, y, isMine, mode, emojiCat: 'smileys', emojiSearch: '' });
  }

  async function handleSend(e?: React.FormEvent) {
    e?.preventDefault();
    if (!activeId || sending) return;
    const trimmed = draft.trim();

    if (editingMsg) {
      if (!trimmed) return;
      setSending(true);
      setErrorMsg(null);
      try {
        const res = await fetch(
          `/api/messages/${encodeURIComponent(activeId)}/${encodeURIComponent(editingMsg.id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'edit', body: trimmed })
          }
        );
        if (!res.ok) {
          setErrorMsg(isAr ? 'تعذر تعديل الرسالة.' : 'Could not edit message.');
          return;
        }
        setEditingMsg(null);
        setDraft('');
        await loadThread(activeId, true);
        void refreshInbox();
      } catch {
        setErrorMsg(isAr ? 'تعذر تعديل الرسالة. حاول مرة أخرى.' : 'Could not edit message. Please try again.');
      } finally {
        setSending(false);
      }
      return;
    }

    if (!trimmed && files.length === 0) return;

    setSending(true);
    setErrorMsg(null);
    notifyTyping(false);
    try {
      let res: Response;
      if (files.length > 0) {
        const fd = new FormData();
        fd.append('body', trimmed);
        fd.append('visibility', internalMode && isStaff ? 'internal' : 'customer_visible');
        if (replyingTo) fd.append('replyToMessageId', replyingTo.id);
        for (const f of files) fd.append('files', f);
        res = await fetch(`/api/messages/${encodeURIComponent(activeId)}`, {
          method: 'POST',
          body: fd
        });
      } else {
        res = await fetch(`/api/messages/${encodeURIComponent(activeId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            body: trimmed,
            visibility: internalMode && isStaff ? 'internal' : 'customer_visible',
            replyToMessageId: replyingTo?.id ?? null
          })
        });
      }

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(err.error ?? (isAr ? 'تعذر إرسال الرسالة.' : 'Could not send message.'));
        return;
      }

      const updated = (await res.json()) as MessagingThreadPayload;
      setThread(updated);
      setDraft('');
      setFiles([]);
      setReplyingTo(null);
      setShowEmoji(false);
      setShowTemplates(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      void refreshInbox();
    } catch {
      setErrorMsg(
        isAr
          ? 'تعذر تأكيد إرسال الرسالة. تحقّق من المحادثة قبل إعادة المحاولة.'
          : 'We couldn’t confirm that your message was sent. Check the conversation before trying again.'
      );
    } finally {
      setSending(false);
    }
  }

  useEffect(() => {
    messagingMountedRef.current = true;
    return () => {
      messagingMountedRef.current = false;
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder) {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } finally {
          recorder.stream.getTracks().forEach((track) => track.stop());
        }
      }
      recordChunksRef.current = [];
    };
  }, []);

  async function startVoiceRecording() {
    if (isRecording || !activeId) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setErrorMsg(isAr ? 'المتصفح لا يدعم تسجيل الصوت.' : 'Microphone recording is not supported.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!messagingMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      try {
        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
            ? 'audio/ogg;codecs=opus'
            : 'audio/webm';
        const recorder = new MediaRecorder(stream, { mimeType });
        recordChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
        };
        recorderRef.current = recorder;
        recordStartRef.current = Date.now();
        setRecordSeconds(0);
        setIsRecording(true);
        recorder.start(250);
        recordTimerRef.current = setInterval(() => {
          setRecordSeconds(Math.floor((Date.now() - recordStartRef.current) / 1000));
        }, 500);
      } catch (error) {
        const recorder = recorderRef.current;
        if (recorder && recorder.stream === stream) {
          recorder.ondataavailable = null;
          recorder.onstop = null;
          recorderRef.current = null;
        }
        stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
        throw error;
      }
    } catch {
      setErrorMsg(
        isAr ? 'يرجى السماح بالوصول للميكروفون.' : 'Please allow microphone access to record.'
      );
    }
  }

  function stopVoiceRecording(shouldSend: boolean) {
    const rec = recorderRef.current;
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (!rec) {
      setIsRecording(false);
      return;
    }
    const elapsedMs = Math.max(500, Date.now() - recordStartRef.current);
    rec.onstop = async () => {
      rec.stream.getTracks().forEach((t) => t.stop());
      setIsRecording(false);
      if (!shouldSend || !activeId || recordChunksRef.current.length === 0) return;

      const baseMime = (rec.mimeType || 'audio/webm').split(';')[0]!;
      const ext = baseMime.includes('ogg') ? 'ogg' : 'webm';
      const blob = new Blob(recordChunksRef.current, { type: baseMime });
      const audioFile = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: baseMime });

      setSending(true);
      setErrorMsg(null);
      try {
        const fd = new FormData();
        fd.append('body', isAr ? '🎙️ رسالة صوتية' : '🎙️ Voice message');
        fd.append('visibility', internalMode && isStaff ? 'internal' : 'customer_visible');
        fd.append('durationMs', String(elapsedMs));
        if (replyingTo) fd.append('replyToMessageId', replyingTo.id);
        fd.append('files', audioFile);

        const res = await fetch(`/api/messages/${encodeURIComponent(activeId)}`, {
          method: 'POST',
          body: fd
        });
        if (res.ok) {
          const updated = (await res.json()) as MessagingThreadPayload;
          setThread(updated);
          setReplyingTo(null);
          void refreshInbox();
        }
      } finally {
        setSending(false);
      }
    };
    rec.stop();
    recorderRef.current = null;
  }

  async function runMessageAction(
    messageId: string,
    payload:
      | { action: 'react'; emoji: string }
      | { action: 'pin' }
      | { action: 'star' }
      | { action: 'delete' }
      | { action: 'forward'; targetConversationId: string }
  ) {
    if (!activeId) return;
    setContextMenu(null);
    const res = await fetch(
      `/api/messages/${encodeURIComponent(activeId)}/${encodeURIComponent(messageId)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      }
    );
    if (res.ok) {
      await loadThread(activeId, true);
      void refreshInbox();
    }
  }

  async function runBulkSelected(action: 'copy' | 'star' | 'delete') {
    if (!thread || selectedMsgIds.size === 0) return;
    const targets = thread.messages.filter((m) => selectedMsgIds.has(m.id) && !m.deletedAt);
    if (action === 'copy') {
      const text = targets.map((m) => `[${m.authorName}] ${m.body}`).join('\n');
      void navigator.clipboard?.writeText(text);
      showToast(isAr ? 'تم نسخ الرسائل المحددة' : `Copied ${targets.length} messages`);
    } else if (action === 'star') {
      await Promise.all(
        targets.map((m) => runMessageAction(m.id, { action: 'star' }))
      );
      showToast(isAr ? 'تم التحديث' : 'Updated starred messages');
    } else if (action === 'delete') {
      const deletable = targets.filter((m) => m.authorUserId === currentUserId || isStaff);
      await Promise.all(
        deletable.map((m) => runMessageAction(m.id, { action: 'delete' }))
      );
      showToast(isAr ? 'تم حذف الرسائل' : `Deleted ${deletable.length} messages`);
    }
    setSelectMode(false);
    setSelectedMsgIds(new Set());
  }

  async function updateConvState(
    convId: string,
    payload: {
      pinned?: boolean;
      muted?: boolean;
      archived?: boolean;
      markedUnread?: boolean;
      status?: 'open' | 'closed' | 'read_only' | 'archived';
    }
  ) {
    setOpenRowMenuId(null);
    const res = await fetch(`/api/messages/${encodeURIComponent(convId)}/state`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      await refreshInbox();
      if (convId === activeId) await loadThread(convId, true);
      router.refresh();
    }
  }

  async function runAiAssist(mode: 'summarize' | 'draft_reply') {
    if (!activeId || aiLoading) return;
    setShowAiMenu(false);
    setAiLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/messages/${encodeURIComponent(activeId)}/assist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, locale: isAr ? 'ar' : 'en' })
      });
      if (!res.ok) {
        setErrorMsg(isAr ? 'تعذر تشغيل المساعد الآن.' : 'Assistant unavailable right now.');
        return;
      }
      const data = (await res.json()) as { source: string; text: string };
      if (mode === 'summarize') {
        setAiSummary({ source: data.source, text: data.text });
      } else {
        setDraft(data.text);
        textareaRef.current?.focus();
      }
    } finally {
      setAiLoading(false);
    }
  }

  async function handleCreateConversation(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    if (isStaff && !newOrgId) {
      setErrorMsg(isAr ? 'اختر شركة أولاً.' : 'Please choose an organization.');
      return;
    }
    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organizationId: isStaff ? newOrgId : undefined,
          subject: newSubject.trim() || undefined,
          initialMessage: newInitialMessage.trim() || undefined
        })
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setErrorMsg(err.error ?? (isAr ? 'تعذر بدء المحادثة.' : 'Could not start conversation.'));
        return;
      }
      const data = (await res.json()) as { conversationId?: string };
      setShowNewModal(false);
      setNewSubject('');
      setNewInitialMessage('');
      await refreshInbox();
      if (data.conversationId) selectConversation(data.conversationId);
    } finally {
      setCreating(false);
    }
  }

  function addFilesToQueue(incoming: FileList | File[]) {
    setFiles((prev) => [...prev, ...Array.from(incoming)].slice(0, 6));
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = e.clipboardData?.items;
    if (!items) return;
    const pasted: File[] = [];
    for (const item of Array.from(items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) pasted.push(f);
      }
    }
    if (pasted.length > 0) {
      e.preventDefault();
      addFilesToQueue(pasted);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) addFilesToQueue(e.dataTransfer.files);
  }

  function isContactOnline(
    isBlinkeraThread: boolean,
    contactUserId: string | null,
    serverOnline: boolean
  ): boolean {
    if (isBlinkeraThread) return true;
    if (contactUserId && liveOnlineIds.has(contactUserId)) return true;
    if (contactUserId && liveLastSeenMap[contactUserId] && !liveOnlineIds.has(contactUserId)) {
      return false;
    }
    return serverOnline;
  }

  function resolvedLastSeen(contactUserId: string | null, serverLastSeen: string | null): string | null {
    if (contactUserId && liveLastSeenMap[contactUserId]) return liveLastSeenMap[contactUserId]!;
    return serverLastSeen;
  }

  const unreadTotal = useMemo(
    () => conversations.filter((c) => !c.archivedAt).reduce((s, c) => s + c.unreadCount, 0),
    [conversations]
  );

  const filteredConversations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations.filter((c) => {
      if (inboxFilter === 'archived') {
        if (!c.archivedAt) return false;
      } else {
        if (c.archivedAt) return false;
        if (inboxFilter === 'unread' && c.unreadCount === 0) return false;
        if (inboxFilter === 'pinned' && !c.pinnedAt) return false;
        if ((inboxFilter === 'buyer' || inboxFilter === 'provider' || inboxFilter === 'both')
          && conversationAudience(c) !== inboxFilter) return false;
      }
      if (!q) return true;
      return (
        c.subject.toLowerCase().includes(q) ||
        (c.contactName ?? '').toLowerCase().includes(q) ||
        (c.organizationName ?? '').toLowerCase().includes(q) ||
        (c.lastMessageBody ?? '').toLowerCase().includes(q)
      );
    });
  }, [conversations, inboxFilter, search]);

  const inboxViewKey = `${inboxFilter}\u0000${search}`;
  const [inboxDisplay, setInboxDisplay] = useState({ key: '', count: 60 });
  const visibleConversationCount = inboxDisplay.key === inboxViewKey ? inboxDisplay.count : 60;
  const activeConv = thread?.conversation ?? null;
  const activeOnline = activeConv
    ? isContactOnline(
        activeConv.isBlinkeraThread,
        activeConv.contactUserId,
        activeConv.contactOnline
      )
    : false;
  const activeLastSeen = activeConv
    ? resolvedLastSeen(activeConv.contactUserId, activeConv.contactLastSeenAt)
    : null;

  const activeTyping = useMemo(() => {
    if (!activeId) return [];
    return Array.from(
      new Set([...(liveTypingMap[activeId] ?? []), ...(activeConv?.typingUsers ?? [])])
    );
  }, [activeId, liveTypingMap, activeConv?.typingUsers]);

  const visibleMessages = useMemo(() => {
    if (!thread) return [];
    const q = threadSearch.trim().toLowerCase();
    if (!q) return thread.messages;
    return thread.messages.filter(
      (m) => m.body.toLowerCase().includes(q) || m.authorName.toLowerCase().includes(q)
    );
  }, [thread, threadSearch]);

  const sharedMedia = useMemo(() => {
    if (!thread) return { images: [], audios: [], files: [] };
    const images: Array<{ id: string; fileName: string; url: string }> = [];
    const audios: Array<{ id: string; fileName: string; url: string; durationMs: number | null }> = [];
    const docs: Array<{ id: string; fileName: string; url: string; sizeBytes: number }> = [];
    for (const m of thread.messages) {
      if (m.deletedAt) continue;
      for (const att of m.attachments) {
        const url = `/api/attachments/${att.id}`;
        if (att.mimeType.startsWith('image/')) images.push({ id: att.id, fileName: att.fileName, url });
        else if (att.mimeType.startsWith('audio/'))
          audios.push({ id: att.id, fileName: att.fileName, url, durationMs: m.durationMs });
        else docs.push({ id: att.id, fileName: att.fileName, url, sizeBytes: att.sizeBytes });
      }
    }
    return { images, audios, files: docs };
  }, [thread]);

  const starredInThread = useMemo(
    () => (thread?.messages ?? []).filter((m) => m.isStarred && !m.deletedAt),
    [thread]
  );

  return (
    <div
      ref={inboxRootRef}
      tabIndex={-1}
      className="flex h-[calc(100dvh-56px)] w-full overflow-hidden bg-white lg:h-dvh"
      dir={isAr ? 'rtl' : 'ltr'}
    >
      {/* ─── LEFT PANE: Collapsible Conversations Sidebar ─────────────── */}
      <aside
        className={`${
          mobileShowThread ? 'hidden md:flex' : 'flex'
        } ${
          sidebarCollapsed ? 'md:w-[74px]' : 'w-full md:w-[290px] lg:w-[330px] xl:w-[360px]'
        } shrink-0 flex-col border-e border-slate-200/80 bg-white transition-[width] duration-200 ease-out`}
      >
        {sidebarCollapsed ? (
          /* Collapsed Slim Avatar Rail */
          <div className="flex flex-1 flex-col items-center py-3 gap-2.5 overflow-y-auto">
            <button aria-label={isAr ? 'توسيع قائمة المحادثات' : 'Expand chats panel'}
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              title={isAr ? 'توسيع قائمة المحادثات' : 'Expand chats panel'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition"
            >
              <ChevronDoubleRightIcon className={`h-4 w-4 ${isAr ? 'rotate-180' : ''}`} />
            </button>
            <button aria-label={isAr ? 'محادثة جديدة' : 'New chat'}
              type="button"
              onClick={() => setShowNewModal(true)}
              title={isAr ? 'محادثة جديدة' : 'New chat'}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#18442e] text-white hover:bg-[#133825] transition shadow-xs"
            >
              <PlusIcon className="h-4 w-4 stroke-[2.5]" />
            </button>
            <div className="w-8 h-px bg-slate-100 my-0.5" />
            {conversations
              .filter((c) => !c.archivedAt)
              .map((conv) => {
                const selected = conv.id === activeId;
                const title = conv.isBlinkeraThread
                  ? 'Blinkera'
                  : conv.contactName || conv.organizationName || conv.subject;
                const online = isContactOnline(
                  conv.isBlinkeraThread,
                  conv.contactUserId,
                  conv.contactOnline
                );
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => selectConversation(conv.id)}
                    title={title}
                    aria-label={conv.unreadCount > 0
                      ? `${title}, ${isAr ? `${conv.unreadCount} غير مقروءة` : `${conv.unreadCount} unread`}`
                      : title}
                    aria-current={selected ? 'true' : undefined}
                    className={`relative rounded-full transition-all duration-150 ${
                      selected
                        ? 'ring-2 ring-[#18442e] ring-offset-2 ring-offset-white'
                        : 'opacity-85 hover:opacity-100 hover:ring-2 hover:ring-slate-200 hover:ring-offset-2 hover:ring-offset-white'
                    }`}
                  >
                    <ContactAvatar isAr={isAr}
                      isBlinkera={conv.isBlinkeraThread}
                      name={title}
                      avatarUrl={conv.contactAvatarUrl}
                      online={online}
                    />
                    {conv.unreadCount > 0 ? (
                      <span className="absolute -top-0.5 -end-0.5 inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#18442e] px-1 text-[10px] font-bold text-white ring-2 ring-white">
                        {conv.unreadCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
          </div>
        ) : (
          /* Expanded Full Chat List */
          <>
            <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="text-[18px] font-bold tracking-tight text-slate-900 m-0">
                    {isAr ? 'الرسائل' : 'Messages'}
                  </h2>
                  {unreadTotal > 0 ? (
                    <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#18442e] px-1.5 text-[11px] font-bold text-white">
                      {unreadTotal}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowNewModal(true)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#18442e] px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-[#133825] transition shadow-xs"
                  >
                    <PlusIcon className="h-3.5 w-3.5 stroke-[2.5]" />
                    <span>{isAr ? 'جديد' : 'New'}</span>
                  </button>
                  <button aria-label={isAr ? 'تصغير قائمة المحادثات' : 'Collapse chats panel'}
                    type="button"
                    onClick={() => setSidebarCollapsed(true)}
                    title={isAr ? 'تصغير قائمة المحادثات' : 'Collapse chats panel'}
                    className="hidden md:inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 transition"
                  >
                    <ChevronDoubleLeftIcon className={`h-4 w-4 ${isAr ? 'rotate-180' : ''}`} />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-full bg-slate-100/90 border border-transparent focus-within:bg-white focus-within:border-[#18442e]/40 px-3.5 h-9 transition">
                <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 shrink-0" />
                <input aria-label={isAr ? 'البحث في المحادثات' : 'Search chats'}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isAr ? 'ابحث في المحادثات...' : 'Search chats...'}
                  style={{ border: 0, background: 'transparent', padding: 0, margin: 0, boxShadow: 'none', outline: 'none' }}
                  className="flex-1 min-w-0 text-[13px] text-slate-800 placeholder:text-slate-400"
                />
                {search ? (
                  <button aria-label={isAr ? 'مسح البحث' : 'Clear search'} type="button" onClick={() => setSearch('')} className="text-slate-400 hover:text-slate-600">
                    <XMarkIcon className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                {(
                  [
                    { key: 'all', label: isAr ? 'الكل' : 'All' },
                    ...(isStaff ? [
                      { key: 'buyer' as const, label: isAr ? 'المشترون' : 'Buyers' },
                      { key: 'provider' as const, label: isAr ? 'الموردون' : 'Providers' },
                      { key: 'both' as const, label: isAr ? 'بين الطرفين' : 'Buyer & provider' }
                    ] : []),
                    { key: 'unread', label: isAr ? 'غير مقروء' : 'Unread' },
                    { key: 'pinned', label: isAr ? 'المثبّتة' : 'Pinned' },
                    { key: 'archived', label: isAr ? 'الأرشيف' : 'Archived' }
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setInboxFilter(tab.key)}
                    className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold transition shrink-0 ${
                      inboxFilter === tab.key
                        ? 'bg-[#18442e] text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-slate-100/90">
              {filteredConversations.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <p className="text-sm font-medium text-slate-500 m-0">
                    {isAr ? 'لا توجد محادثات مطابقة' : 'No conversations found'}
                  </p>
                </div>
              ) : (
                filteredConversations.slice(0, visibleConversationCount).map((conv) => {
                  const selected = conv.id === activeId;
                  const title = conv.isBlinkeraThread
                    ? 'Blinkera'
                    : conv.contactName || conv.organizationName || conv.subject;
                  const rowTyping = liveTypingMap[conv.id]?.length
                    ? liveTypingMap[conv.id]!
                    : conv.typingNames;
                  const online = isContactOnline(
                    conv.isBlinkeraThread,
                    conv.contactUserId,
                    conv.contactOnline
                  );

                  return (
                    <div
                      key={conv.id}
                      className={`group relative flex items-center gap-3 px-3.5 py-3 transition cursor-pointer ${
                        selected ? 'bg-[#e8f5ee]/80' : 'hover:bg-slate-50'
                      }`}
                      onClick={() => selectConversation(conv.id)}
                    >
                    <button
                      type="button"
                      aria-current={selected ? 'true' : undefined}
                      className="flex min-w-0 flex-1 items-center gap-3 m-0 p-0 border-0 bg-transparent text-start text-inherit cursor-pointer rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#18442e]"
                    >
                      <ContactAvatar isAr={isAr}
                        isBlinkera={conv.isBlinkeraThread}
                        name={title}
                        avatarUrl={conv.contactAvatarUrl}
                        online={online}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1 min-w-0">
                            <span className="truncate text-[14px] font-semibold text-slate-900">
                              {title}
                            </span>
                            {conv.isBlinkeraThread ? (
                              <CheckBadgeIcon className="h-4 w-4 text-[#18442e] shrink-0" />
                            ) : null}
                            {isStaff ? <AudienceBadge audience={conversationAudience(conv)} isAr={isAr} /> : null}
                          </span>
                          <span
                            className={`shrink-0 text-[11px] ${
                              conv.unreadCount > 0 ? 'font-semibold text-[#18442e]' : 'text-slate-400'
                            }`}
                          >
                            {formatListDate(conv.lastMessageAt ?? conv.updatedAt, locale)}
                          </span>
                        </div>

                        <div className="mt-0.5 flex items-center justify-between gap-2">
                          <p className="truncate text-[12.5px] m-0">
                            {rowTyping.length > 0 ? (
                              <span className="font-semibold text-emerald-700 animate-pulse">
                                {isAr ? 'يكتب الآن...' : 'typing...'}
                              </span>
                            ) : conv.lastMessageDeleted ? (
                              <span className="italic text-slate-400">
                                {isAr ? 'تم حذف الرسالة' : 'Message deleted'}
                              </span>
                            ) : (
                              <span className="text-slate-500">
                                {conv.lastMessageBody ?? conv.subject}
                              </span>
                            )}
                          </p>

                          <div className="flex items-center gap-1 shrink-0">
                            {conv.pinnedAt ? <PinIcon className="h-3.5 w-3.5 text-slate-400 rotate-45" /> : null}
                            {conv.mutedUntil ? <BellSlashIcon className="h-3.5 w-3.5 text-slate-400" /> : null}
                            {conv.unreadCount > 0 ? (
                              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#18442e] px-1.5 text-[11px] font-bold text-white">
                                {conv.unreadCount}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenRowMenuId((cur) => (cur === conv.id ? null : conv.id));
                        }}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-full hover:bg-slate-200/70 text-slate-500 transition shrink-0"
                        aria-label={isAr ? 'خيارات المحادثة' : 'Conversation options'}
                        aria-expanded={openRowMenuId === conv.id}
                      >
                        <EllipsisVerticalIcon className="h-4 w-4" />
                      </button>

                      {openRowMenuId === conv.id ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute end-3 top-11 z-30 w-44 rounded-xl border border-slate-200 bg-white py-1 shadow-xl text-[12.5px]"
                        >
                          <button
                            type="button"
                            onClick={() => updateConvState(conv.id, { pinned: !conv.pinnedAt })}
                            className="w-full px-3 py-1.5 text-start hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                          >
                            <PinIcon className="h-4 w-4 text-slate-400 rotate-45" />
                            <span>{conv.pinnedAt ? (isAr ? 'إلغاء التثبيت' : 'Unpin') : isAr ? 'تثبيت' : 'Pin'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => updateConvState(conv.id, { muted: !conv.mutedUntil })}
                            className="w-full px-3 py-1.5 text-start hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                          >
                            <BellSlashIcon className="h-4 w-4 text-slate-400" />
                            <span>{conv.mutedUntil ? (isAr ? 'إلغاء الكتم' : 'Unmute') : isAr ? 'كتم' : 'Mute'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateConvState(conv.id, { markedUnread: conv.unreadCount === 0 })
                            }
                            className="w-full px-3 py-1.5 text-start hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                          >
                            <CheckIcon className="h-4 w-4 text-slate-400" />
                            <span>
                              {conv.unreadCount > 0
                                ? isAr ? 'تعليم كمقروء' : 'Mark read'
                                : isAr ? 'تعليم كغير مقروء' : 'Mark unread'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => updateConvState(conv.id, { archived: !conv.archivedAt })}
                            className="w-full px-3 py-1.5 text-start hover:bg-slate-50 flex items-center gap-2 text-slate-700"
                          >
                            <ArchiveBoxIcon className="h-4 w-4 text-slate-400" />
                            <span>{conv.archivedAt ? (isAr ? 'استعادة' : 'Unarchive') : isAr ? 'أرشفة' : 'Archive'}</span>
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
              {filteredConversations.length > visibleConversationCount ? (
                <button
                  type="button"
                  onClick={() => setInboxDisplay({ key: inboxViewKey, count: visibleConversationCount + 60 })}
                  className="w-full px-4 py-3 text-[13px] font-semibold text-[#18442e] hover:bg-slate-50"
                >
                  {isAr
                    ? `عرض المزيد من المحادثات (${filteredConversations.length - visibleConversationCount})`
                    : `Show more conversations (${filteredConversations.length - visibleConversationCount})`}
                </button>
              ) : null}
            </div>
          </>
        )}
      </aside>

      {/* ─── CENTER PANE: Active Thread Canvas ────────────────────────── */}
      <section
        className={`${
          mobileShowThread ? 'flex' : 'hidden md:flex'
        } relative flex-1 flex-col min-w-0 bg-[#efeae2]`}
        onDragOver={(e) => {
          e.preventDefault();
          if (activeConv) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        {isDragging ? (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#18442e]/85 backdrop-blur-xs text-white">
            <div className="rounded-2xl border-2 border-dashed border-white/60 px-10 py-8 text-center">
              <PhotoIcon className="mx-auto h-12 w-12 mb-2 text-emerald-200" />
              <p className="text-base font-semibold m-0">
                {isAr ? 'أفلت الملفات أو الصور هنا لإرفاقها' : 'Drop images or files here to attach'}
              </p>
            </div>
          </div>
        ) : null}

        {!activeConv ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <div className="h-16 w-16 rounded-2xl bg-white border border-slate-200/80 shadow-xs flex items-center justify-center p-3 mb-4">
              <img src="/brand/blinkera-mark.png" alt="Blinkera" className="h-full w-full object-contain" />
            </div>
            <h3 className="text-lg font-semibold text-slate-800 m-0">
              {isAr ? 'محادثات Blinkera' : 'Blinkera Messaging'}
            </h3>
            <p className="mt-1.5 text-sm text-slate-500 max-w-sm">
              {isAr
                ? 'اختر محادثة من القائمة أو ابدأ محادثة جديدة للتواصل اللحظي.'
                : 'Select a chat or start a new conversation with instant delivery, voice notes, and deal context.'}
            </p>
          </div>
        ) : (
          <>
            {/* Thread Header */}
            <header className="flex items-center justify-between gap-2 bg-white px-4 py-2.5 border-b border-slate-200/80 shrink-0 shadow-2xs z-10">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  className="md:hidden p-1.5 rounded-full hover:bg-slate-100 text-slate-600"
                  aria-label={isAr ? 'رجوع' : 'Back'}
                >
                  <ArrowLeftIcon className="h-5 w-5 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen((v) => !v)}
                  className="flex items-center gap-2.5 min-w-0 text-start hover:opacity-90 transition"
                >
                  <ContactAvatar isAr={isAr}
                    isBlinkera={activeConv.isBlinkeraThread}
                    name={activeConv.contactName ?? activeConv.subject}
                    avatarUrl={activeConv.contactAvatarUrl}
                    online={activeOnline}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="truncate text-[14.5px] font-bold text-slate-900 m-0">
                        {activeConv.isBlinkeraThread
                          ? 'Blinkera'
                          : activeConv.contactName || activeConv.organizationName || activeConv.subject}
                      </h2>
                      {activeConv.isBlinkeraThread ? (
                        <CheckBadgeIcon className="h-4 w-4 text-[#18442e] shrink-0" />
                      ) : null}
                      <span className={conversationAudience(activeConv) === 'both' ? 'hidden sm:inline-flex' : 'inline-flex shrink-0'}>
                        <AudienceBadge audience={conversationAudience(activeConv)} isAr={isAr} />
                      </span>
                      {activeConv.status !== 'open' ? (
                        <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                          {activeConv.status.replace('_', ' ')}
                        </span>
                      ) : null}
                    </div>
                    <p className="truncate text-[12px] m-0">
                      {activeTyping.length > 0 ? (
                        <span className="font-semibold text-emerald-700 animate-pulse">
                          {isAr
                            ? `${activeTyping.join('، ')} يكتب الآن...`
                            : `${activeTyping.join(', ')} typing...`}
                        </span>
                      ) : activeOnline ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          <span>{isAr ? 'متصل الآن' : 'Online'}</span>
                          {activeConv.subject ? (
                            <span className="text-slate-400 font-normal">· {activeConv.subject}</span>
                          ) : null}
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          {formatLastSeen(activeLastSeen, locale)}
                          {activeConv.subject ? ` · ${activeConv.subject}` : ''}
                        </span>
                      )}
                    </p>
                  </div>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0 relative">
                <button aria-label={isAr ? 'بحث داخل المحادثة' : 'Search in chat'}
                  type="button"
                  onClick={() => {
                    setShowThreadSearch((v) => !v);
                    setThreadSearch('');
                  }}
                  title={isAr ? 'بحث داخل المحادثة' : 'Search in chat'}
                  className={`p-2 rounded-xl transition ${
                    showThreadSearch
                      ? 'bg-[#e8f5ee] text-[#18442e]'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  <MagnifyingGlassIcon className="h-4.5 w-4.5" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    disabled={aiLoading}
                    aria-label={isAr ? 'مساعد المحادثة' : 'Assist with conversation'}
                    aria-expanded={showAiMenu}
                    onClick={() => setShowAiMenu((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 h-8.5 rounded-xl text-[12px] font-semibold transition ${
                      showAiMenu || aiSummary
                        ? 'bg-[#e8f5ee] text-[#18442e]'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <SparklesIcon className={`h-4 w-4 ${aiLoading ? 'animate-spin' : ''}`} />
                    <span className="hidden lg:inline">{isAr ? 'مساعد' : 'Assist'}</span>
                  </button>

                  {showAiMenu ? (
                    <div className="absolute end-0 top-10 z-30 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl text-[12.5px]">
                      <button
                        type="button"
                        onClick={() => runAiAssist('summarize')}
                        className="w-full rounded-xl px-3 py-2 text-start hover:bg-slate-50 flex items-center gap-2 text-slate-800"
                      >
                        <DocumentTextIcon className="h-4 w-4 text-[#18442e]" />
                        <div>
                          <div className="font-semibold">{isAr ? 'تلخيص المحادثة' : 'Summarize thread'}</div>
                          <div className="text-[11px] text-slate-400">
                            {isAr ? 'أهم النقاط والخطوة القادمة' : 'Key points & next steps'}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => runAiAssist('draft_reply')}
                        className="w-full rounded-xl px-3 py-2 text-start hover:bg-slate-50 flex items-center gap-2 text-slate-800"
                      >
                        <SparklesIcon className="h-4 w-4 text-[#18442e]" />
                        <div>
                          <div className="font-semibold">{isAr ? 'صياغة رد مقترح' : 'Draft smart reply'}</div>
                          <div className="text-[11px] text-slate-400">
                            {isAr ? 'يوضع في خانة الكتابة لمراجعتك' : 'Inserts into composer for review'}
                          </div>
                        </div>
                      </button>
                    </div>
                  ) : null}
                </div>

                <button aria-label={isAr ? 'تفاصيل الصفقة والملفات' : 'Deal context & media'}
                  type="button"
                  onClick={() => setDrawerOpen((v) => !v)}
                  title={isAr ? 'تفاصيل الصفقة والملفات' : 'Deal context & media'}
                  className={`p-2 rounded-xl transition ${
                    drawerOpen
                      ? 'bg-[#e8f5ee] text-[#18442e]'
                      : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                  }`}
                >
                  <InformationCircleIcon className="h-5 w-5" />
                </button>
              </div>
            </header>

            {showThreadSearch ? (
              <div className="flex items-center gap-2 bg-white px-4 py-2 border-b border-slate-200/80 shrink-0">
                <MagnifyingGlassIcon className="h-4 w-4 text-slate-400 shrink-0" />
                <input aria-label={isAr ? 'البحث في رسائل هذه المحادثة' : 'Search messages in this chat'}
                  type="text"
                  autoFocus
                  value={threadSearch}
                  onChange={(e) => setThreadSearch(e.target.value)}
                  placeholder={isAr ? 'ابحث في رسائل هذه المحادثة...' : 'Search messages in this chat...'}
                  style={{ border: 0, background: 'transparent', padding: 0, margin: 0, boxShadow: 'none', outline: 'none' }}
                  className="flex-1 text-[13px] text-slate-800 placeholder:text-slate-400"
                />
                {threadSearch ? (
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {visibleMessages.length} {isAr ? 'نتيجة' : 'found'}
                  </span>
                ) : null}
                <button aria-label={isAr ? 'إغلاق البحث في المحادثة' : 'Close chat search'}
                  type="button"
                  onClick={() => {
                    setShowThreadSearch(false);
                    setThreadSearch('');
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <XMarkIcon className="h-4 w-4" />
                </button>
              </div>
            ) : null}

            {/* Pinned Message Banner */}
            {thread && thread.pinnedMessages.length > 0 ? (
              <div className="flex items-center justify-between gap-2 bg-white/95 backdrop-blur-xs px-4 py-2 border-b border-slate-200/70 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const target = thread.pinnedMessages[pinnedIdx % thread.pinnedMessages.length];
                    if (target) jumpToMessage(target.id);
                    setPinnedIdx((i) => (i + 1) % thread.pinnedMessages.length);
                  }}
                  className="flex items-center gap-2.5 min-w-0 text-start flex-1"
                >
                  <PinIcon className="h-4 w-4 shrink-0 text-[#18442e] rotate-45" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-[#18442e]">
                      {isAr
                        ? `رسالة مثبّتة (${(pinnedIdx % thread.pinnedMessages.length) + 1}/${thread.pinnedMessages.length})`
                        : `Pinned (${(pinnedIdx % thread.pinnedMessages.length) + 1}/${thread.pinnedMessages.length})`}
                    </div>
                    <div className="truncate text-[12px] text-slate-600">
                      {thread.pinnedMessages[pinnedIdx % thread.pinnedMessages.length]?.body}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(true);
                    setDrawerTab('pinned');
                  }}
                  className="text-[11.5px] font-semibold text-[#18442e] hover:underline shrink-0"
                >
                  {isAr ? 'الكل' : 'View all'}
                </button>
              </div>
            ) : null}

            {aiSummary ? (
              <div className="bg-emerald-50/95 border-b border-emerald-200 px-4 py-2.5 shrink-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <SparklesIcon className="h-4 w-4 text-[#18442e] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-bold text-[#18442e] mb-0.5">
                        {aiSummary.source === 'ai'
                          ? isAr ? 'ملخص ذكي (AI)' : 'AI Thread Summary'
                          : isAr ? 'ملخص منسّق للمحادثة' : 'Structured Thread Summary'}
                      </div>
                      <p className="m-0 text-[12.5px] text-slate-700 whitespace-pre-wrap leading-relaxed">
                        {aiSummary.text}
                      </p>
                    </div>
                  </div>
                  <button aria-label={isAr ? 'إغلاق الملخص' : 'Close summary'} type="button" onClick={() => setAiSummary(null)} className="p-1 text-slate-400">
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : null}

            {/* Messages Feed with Centered Blinkera Signature Watermark */}
            <div className="relative flex-1 min-h-0 flex flex-col overflow-hidden bg-[#f5f3ee]">
              {/* Centered Blinkera Watermark */}
              <div
                aria-hidden
                className="pointer-events-none select-none absolute inset-0 z-0 flex flex-col items-center justify-center gap-2.5"
              >
                <div className="flex flex-col items-center opacity-[0.065]">
                  <img
                    src="/brand/blinkera-mark.png"
                    alt=""
                    width={72}
                    height={72}
                    className="h-[68px] w-[68px] object-contain grayscale contrast-125"
                  />
                  <span className="mt-1.5 text-[22px] font-bold tracking-[0.22em] uppercase text-[#18442e]">
                    Blinkera
                  </span>
                  <span className="text-[10.5px] font-medium tracking-[0.18em] uppercase text-[#18442e]/80">
                    {isAr ? 'مراسلات أعمال مُدارة' : 'Managed B2B Messaging'}
                  </span>
                </div>
              </div>

              <div
                ref={feedRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                  setShowScrollBottom(distFromBottom > 220);
                }}
                className="relative z-10 flex-1 overflow-y-auto px-3 sm:px-6 lg:px-10 py-4 space-y-1.5"
                style={{
                  backgroundImage:
                    'radial-gradient(rgba(24,68,46,0.045) 1px, transparent 1px)',
                  backgroundSize: '24px 24px'
                }}
              >
              {loadingThread && !thread ? (
                <LoadingSkeleton label={isAr ? 'جاري تحميل المحادثة...' : 'Loading messages...'} />
              ) : (
                visibleMessages.map((msg, idx) => {
                  const prev = idx > 0 ? visibleMessages[idx - 1] : null;
                  const showDay =
                    !prev ||
                    new Date(prev.createdAt).toDateString() !== new Date(msg.createdAt).toDateString();
                  const isMine = msg.authorUserId === currentUserId && !msg.isSystemEvent;
                  const isInternal = msg.visibility === 'internal';
                  const isDeleted = Boolean(msg.deletedAt);
                  const isGrouped =
                    Boolean(prev) &&
                    !showDay &&
                    prev!.authorUserId === msg.authorUserId &&
                    prev!.isSystemEvent === msg.isSystemEvent &&
                    prev!.visibility === msg.visibility &&
                    new Date(msg.createdAt).getTime() - new Date(prev!.createdAt).getTime() < 240_000;

                  const images = msg.attachments.filter((a) => a.mimeType.startsWith('image/'));
                  const audios = msg.attachments.filter((a) => a.mimeType.startsWith('audio/'));
                  const docs = msg.attachments.filter(
                    (a) => !a.mimeType.startsWith('image/') && !a.mimeType.startsWith('audio/')
                  );
                  const isHighlighted = highlightedMsgId === msg.id;
                  const isSelected = selectedMsgIds.has(msg.id);

                  return (
                    <div
                      key={msg.id}
                      id={`msg-${msg.id}`}
                      className={`${isGrouped ? 'mt-0.5' : 'mt-3'} ${
                        isSelected ? 'rounded-xl bg-[#18442e]/8 px-2 py-1 -mx-2' : ''
                      }`}
                    >
                      {showDay ? (
                        <div className="my-4 flex justify-center">
                          <span className="rounded-full bg-white/95 border border-slate-200/80 px-3.5 py-0.5 text-[11px] font-semibold text-slate-500 shadow-2xs">
                            {formatDayLabel(msg.createdAt, locale)}
                          </span>
                        </div>
                      ) : null}

                      <div
                        className={`group flex items-end gap-2 ${
                          isMine ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        {selectMode && !isDeleted ? (
                          <input aria-label={isAr ? 'تحديد الرسالة' : 'Select message'}
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => {
                              setSelectedMsgIds((prevSet) => {
                                const next = new Set(prevSet);
                                if (next.has(msg.id)) next.delete(msg.id);
                                else next.add(msg.id);
                                return next;
                              });
                            }}
                            className="mb-3 h-4 w-4 rounded accent-[#18442e] cursor-pointer shrink-0"
                          />
                        ) : null}

                        {!isMine ? (
                          <div className="w-8 shrink-0">
                            {!isGrouped ? (
                              <ContactAvatar isAr={isAr}
                                isBlinkera={msg.authorRole === 'blinkera'}
                                name={msg.authorName}
                                avatarUrl={msg.authorAvatarUrl}
                                size="sm"
                              />
                            ) : null}
                          </div>
                        ) : null}

                        {/* Clean WhatsApp hover smiley on LEFT of mine */}
                        {isMine && !isDeleted && !selectMode ? (
                          <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center mb-1 shrink-0">
                            <button aria-label={isAr ? 'تفاعل' : 'React'}
                              type="button"
                              onClick={(e) => openBubbleContextMenu(e, msg, true, 'react')}
                              title={isAr ? 'تفاعل' : 'React'}
                              className="h-7 w-7 rounded-full bg-white/95 hover:bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center text-slate-500 hover:text-slate-800 transition"
                            >
                              <FaceSmileIcon className="h-4 w-4" />
                            </button>
                          </div>
                        ) : null}

                        <div
                          className={`relative max-w-[82%] sm:max-w-[66%] flex flex-col ${
                            isMine ? 'items-end' : 'items-start'
                          }`}
                        >
                          <div
                            onContextMenu={(e) => {
                              if (!isDeleted) openBubbleContextMenu(e, msg, isMine, 'menu');
                            }}
                            className={`relative rounded-2xl px-3.5 py-2 shadow-xs transition-all ${
                              isHighlighted ? 'ring-2 ring-amber-400 ring-offset-2' : ''
                            } ${
                              isInternal
                                ? 'bg-amber-50 text-amber-950 border border-amber-300/80'
                                : isMine
                                  ? 'bg-[#18442e] text-white rounded-ee-sm'
                                  : 'bg-white text-slate-900 border border-slate-200/70 rounded-es-sm'
                            }`}
                          >
                            {!isDeleted && !selectMode ? (
                              <button aria-label={isAr ? 'خيارات الرسالة' : 'Message menu'}
                                type="button"
                                onClick={(e) => openBubbleContextMenu(e, msg, isMine, 'menu')}
                                title={isAr ? 'خيارات الرسالة' : 'Message menu'}
                                className={`opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity absolute top-1 end-1 z-10 flex h-6 w-6 items-center justify-center rounded-full ${
                                  isInternal
                                    ? 'bg-amber-50/95 text-amber-700 hover:text-amber-950'
                                    : isMine
                                      ? 'bg-[#18442e]/95 text-white/80 hover:text-white'
                                      : 'bg-white/95 text-slate-500 hover:text-slate-800'
                                }`}
                              >
                                <ChevronDownIcon className="h-4 w-4" />
                              </button>
                            ) : null}
                            {isInternal ? (
                              <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-amber-800">
                                <LockClosedIcon className="h-3 w-3" />
                                <span>
                                  {isAr
                                    ? 'ملاحظة داخلية لفريق العمليات'
                                    : 'Internal Team Note (hidden from customer)'}
                                </span>
                              </div>
                            ) : null}

                            {!isGrouped && (!isMine || msg.senderRole) ? (
                              <div className={`mb-0.5 flex flex-wrap items-center gap-1 text-[11.5px] font-semibold ${isMine && !isInternal ? 'text-white' : 'text-[#18442e]'}`}>
                                <span>{isMine ? (isAr ? 'أنت' : 'You') : msg.authorName}</span>
                                {msg.authorRole === 'blinkera' ? (
                                  <CheckBadgeIcon className={`h-3.5 w-3.5 ${isMine && !isInternal ? 'text-white' : 'text-[#18442e]'}`} />
                                ) : null}
                                {msg.senderRole ? (
                                  <span data-sender-role={msg.senderRole} className="font-medium opacity-90">
                                    · {{
                                      buyer: isAr ? 'مشتري' : 'Buyer',
                                      provider: isAr ? 'مورد' : 'Provider',
                                      ops: isAr ? 'فريق بلينكيرا' : 'Blinkera team',
                                      system: isAr ? 'رسالة تلقائية' : 'Automated message'
                                    }[msg.senderRole]}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}

                            {msg.forwardedFromMessageId ? (
                              <div
                                className={`mb-1 flex items-center gap-1 text-[11px] italic ${
                                  isMine && !isInternal ? 'text-emerald-200' : 'text-slate-400'
                                }`}
                              >
                                <ArrowUturnRightIcon className="h-3 w-3" />
                                <span>{isAr ? 'رسالة محوّلة' : 'Forwarded'}</span>
                              </div>
                            ) : null}

                            {msg.replyTo && !isDeleted ? (
                              <button
                                type="button"
                                onClick={() => jumpToMessage(msg.replyTo!.id)}
                                className={`mb-2 w-full rounded-lg border-s-[3px] px-2.5 py-1.5 text-start text-[12px] transition ${
                                  isMine && !isInternal
                                    ? 'border-emerald-300 bg-white/12 text-emerald-50 hover:bg-white/18'
                                    : 'border-[#18442e] bg-slate-100/90 text-slate-700 hover:bg-slate-200/70'
                                }`}
                              >
                                <div className="font-semibold text-[11px]">{msg.replyTo.authorName}</div>
                                <div className="truncate opacity-85">
                                  {msg.replyTo.isDeleted
                                    ? isAr ? 'تم حذف الرسالة' : 'Message deleted'
                                    : msg.replyTo.body}
                                </div>
                              </button>
                            ) : null}

                            {isDeleted ? (
                              <p
                                className={`m-0 flex items-center gap-1.5 text-[13px] italic ${
                                  isMine && !isInternal ? 'text-emerald-100/75' : 'text-slate-400'
                                }`}
                              >
                                <svg
                                  viewBox="0 0 20 20"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth={1.6}
                                  className="h-3.5 w-3.5 shrink-0 opacity-80"
                                  aria-hidden
                                >
                                  <circle cx="10" cy="10" r="7.5" />
                                  <path d="M5 5l10 10" />
                                </svg>
                                <span>
                                  {isAr ? 'تم حذف هذه الرسالة' : 'This message was deleted'}
                                </span>
                              </p>
                            ) : (
                              <>
                                {audios.length > 0 ? (
                                  <div className="space-y-1.5 mb-1.5">
                                    {audios.map((aud) => (
                                      <VoiceNotePlayer isAr={isAr}
                                        key={aud.id}
                                        src={`/api/attachments/${aud.id}`}
                                        durationMs={msg.durationMs}
                                        isMine={isMine && !isInternal}
                                      />
                                    ))}
                                  </div>
                                ) : null}

                                {images.length > 0 ? (
                                  <div
                                    className={`mb-1.5 grid gap-1.5 ${
                                      images.length > 1 ? 'grid-cols-2' : 'grid-cols-1'
                                    }`}
                                  >
                                    {images.map((img) => {
                                      const url = `/api/attachments/${img.id}`;
                                      return (
                                        <button
                                          key={img.id}
                                          type="button"
                                          onClick={() => setLightboxUrl(url)}
                                          className="overflow-hidden rounded-xl border border-black/10 block"
                                        >
                                          <img
                                            src={url}
                                            alt={img.fileName}
                                            className="max-h-64 w-full object-cover hover:opacity-95 transition"
                                          />
                                        </button>
                                      );
                                    })}
                                  </div>
                                ) : null}

                                {docs.length > 0 ? (
                                  <div className="mb-1 space-y-1.5">
                                    {docs.map((doc) => {
                                      const badge = fileBadgeInfo(doc.fileName);
                                      return (
                                        <a
                                          key={doc.id}
                                          href={`/api/attachments/${doc.id}`}
                                          target="_blank"
                                          rel="noreferrer"
                                          className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs no-underline transition ${
                                            isMine && !isInternal
                                              ? 'bg-white/12 text-white hover:bg-white/18 border border-white/10'
                                              : 'bg-slate-50 text-slate-800 hover:bg-slate-100 border border-slate-200/80'
                                          }`}
                                        >
                                          <span
                                            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-[10px] font-bold tracking-wider ${
                                              isMine && !isInternal
                                                ? 'bg-white/15 text-white border-white/20'
                                                : badge.cls
                                            }`}
                                          >
                                            {badge.ext}
                                          </span>
                                          <div className="min-w-0 flex-1">
                                            <div className="truncate font-semibold text-[13px]">
                                              {doc.fileName}
                                            </div>
                                            <div className="text-[11px] opacity-70 mt-0.5">
                                              {formatBytes(doc.sizeBytes)}
                                            </div>
                                          </div>
                                          <span
                                            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                                              isMine && !isInternal
                                                ? 'bg-white/10 text-white'
                                                : 'bg-white text-slate-600 border border-slate-200/80'
                                            }`}
                                          >
                                            <ArrowDownTrayIcon className="h-3.5 w-3.5" />
                                          </span>
                                        </a>
                                      );
                                    })}
                                  </div>
                                ) : null}

                                {msg.body &&
                                !(audios.length > 0 && msg.body.startsWith('🎙️')) &&
                                !((docs.length > 0 || images.length > 0) && msg.body.trim().startsWith('📎')) ? (
                                  <p dir="auto" className="m-0 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">
                                    {highlightMatch(msg.body, threadSearch)}
                                  </p>
                                ) : null}
                              </>
                            )}

                            <div
                              className={`mt-1 flex items-center justify-end gap-1.5 text-[10.5px] ${
                                isInternal
                                  ? 'text-amber-700/80'
                                  : isMine
                                    ? 'text-emerald-100/80'
                                    : 'text-slate-400'
                              }`}
                            >
                              {msg.pinnedAt ? (
                                <span title={isAr ? 'مثبّتة' : 'Pinned'} className="inline-flex items-center">
                                  <PinIcon className="h-3 w-3 rotate-45 opacity-80" />
                                </span>
                              ) : null}
                              {msg.isStarred ? (
                                <StarIconSolid className="h-3 w-3 text-amber-400" />
                              ) : null}
                              {msg.editedAt && !isDeleted ? (
                                <span className="italic">{isAr ? 'معدّلة' : 'edited'}</span>
                              ) : null}
                              <span>{formatTime(msg.createdAt, locale)}</span>
                              {isMine && !isInternal ? (
                                <DoubleCheck read={msg.readCount > 1} isAr={isAr} />
                              ) : null}
                            </div>
                          </div>

                          {msg.reactions.length > 0 && !isDeleted ? (
                            <div className="-mt-2 relative z-10 flex flex-wrap gap-1 px-2">
                              {msg.reactions.map((r) => (
                                <button
                                  key={r.emoji}
                                  type="button"
                                  onClick={() =>
                                    runMessageAction(msg.id, { action: 'react', emoji: r.emoji })
                                  }
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-semibold shadow-xs ring-2 ring-[#f5f3ee] transition hover:scale-105 ${
                                    r.reactedByMe
                                      ? 'border-[#18442e]/40 bg-[#e8f5ee] text-[#18442e]'
                                      : 'border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <span>{r.emoji}</span>
                                  <span>{r.count}</span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>

                        {/* Clean WhatsApp hover smiley on RIGHT of incoming */}
                        {!isMine && !isDeleted && !selectMode ? (
                          <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center mb-1 shrink-0">
                            <button aria-label={isAr ? 'تفاعل' : 'React'}
                              type="button"
                              onClick={(e) => openBubbleContextMenu(e, msg, false, 'react')}
                              title={isAr ? 'تفاعل' : 'React'}
                              className="h-7 w-7 rounded-full bg-white/95 hover:bg-white border border-slate-200/80 shadow-2xs flex items-center justify-center text-slate-500 hover:text-slate-800 transition"
                            >
                              <FaceSmileIcon className="h-4 w-4" />
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}

              {activeTyping.length > 0 ? (
                <div className="flex items-center gap-2 pt-2">
                  <div className="rounded-2xl rounded-es-sm bg-white border border-slate-200/70 px-3.5 py-2 shadow-xs flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-600 animate-bounce [animation-delay:-0.2s]" />
                    <span className="h-2 w-2 rounded-full bg-emerald-600 animate-bounce [animation-delay:-0.1s]" />
                    <span className="h-2 w-2 rounded-full bg-emerald-600 animate-bounce" />
                    <span className="ms-1 text-[11.5px] text-slate-500">
                      {activeTyping.join(', ')}
                    </span>
                  </div>
                </div>
              ) : null}

              <div ref={messagesEndRef} />
            </div>
            </div>

            {/* Scroll-to-bottom floating pill */}
            {showScrollBottom ? (
              <button
                type="button"
                onClick={() => scrollToBottom(true)}
                aria-label={isAr ? 'الانتقال إلى أحدث الرسائل' : 'Scroll to latest'}
                className="absolute bottom-24 end-6 z-20 flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-lg hover:bg-slate-50 transition"
              >
                <ArrowDownIcon className="h-4 w-4" />
              </button>
            ) : null}

            {errorMsg ? (
              <ToastMessage kind="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
            ) : null}

            {/* Multi-Select Bottom Action Bar */}
            {selectMode ? (
              <div className="flex items-center justify-between gap-3 bg-white border-t border-slate-200 px-4 py-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <button aria-label={isAr ? 'إلغاء تحديد الرسائل' : 'Cancel message selection'}
                    type="button"
                    onClick={() => {
                      setSelectMode(false);
                      setSelectedMsgIds(new Set());
                    }}
                    className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                  <span className="text-sm font-semibold text-slate-800">
                    {isAr ? `تم تحديد ${selectedMsgIds.size}` : `${selectedMsgIds.size} selected`}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={selectedMsgIds.size === 0}
                    onClick={() => runBulkSelected('copy')}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    {isAr ? 'نسخ' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    disabled={selectedMsgIds.size === 0}
                    onClick={() => runBulkSelected('star')}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    {isAr ? 'تمييز' : 'Star'}
                  </button>
                  <button
                    type="button"
                    disabled={selectedMsgIds.size === 0}
                    onClick={() => runBulkSelected('delete')}
                    className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-40"
                  >
                    {isAr ? 'حذف' : 'Delete'}
                  </button>
                </div>
              </div>
            ) : (
              <>
                {editingMsg ? (
                  <div className="flex items-center justify-between gap-2 bg-amber-50 border-t border-amber-200 px-4 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-bold text-amber-800">
                        {isAr ? 'تعديل الرسالة' : 'Editing message'}
                      </div>
                      <div className="truncate text-amber-900/80">{editingMsg.body}</div>
                    </div>
                    <button aria-label={isAr ? 'إلغاء تعديل الرسالة' : 'Cancel editing message'}
                      type="button"
                      onClick={() => {
                        setEditingMsg(null);
                        setDraft('');
                      }}
                      className="p-1 text-amber-700 hover:bg-amber-100 rounded"
                    >
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  </div>
                ) : replyingTo ? (
                  <div className="flex items-center justify-between gap-2 bg-white border-t border-slate-200 px-4 py-2 text-xs">
                    <div className="min-w-0 border-s-[3px] border-[#18442e] ps-2.5">
                      <div className="font-semibold text-[#18442e]">{replyingTo.authorName}</div>
                      <div className="truncate text-slate-500">{replyingTo.body}</div>
                    </div>
                    <button aria-label={isAr ? 'إلغاء الرد' : 'Cancel reply'}
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="p-1 text-slate-400 hover:text-slate-700"
                    >
                      <XMarkIcon className="h-4 w-4" />
                    </button>
                  </div>
                ) : null}

                {files.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2 bg-white border-t border-slate-100 px-4 py-2">
                    {files.map((f, idx) => (
                      <div
                        key={`${f.name}-${idx}`}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
                      >
                        <PaperClipIcon className="h-3.5 w-3.5 text-[#18442e]" />
                        <span className="max-w-[160px] truncate font-medium">{f.name}</span>
                        <span className="text-[10.5px] text-slate-400">{formatBytes(f.size)}</span>
                        <button aria-label={isAr ? 'إزالة المرفق' : 'Remove attachment'}
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <XMarkIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : null}

                {showEmoji ? (
                  <div className="bg-white border-t border-slate-200 px-4 py-2 flex flex-wrap gap-1.5">
                    {EMOJI_PICKER.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => {
                          setDraft((prev) => `${prev}${em}`);
                          textareaRef.current?.focus();
                        }}
                        className="h-8 w-8 rounded-lg hover:bg-slate-100 text-lg flex items-center justify-center transition"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                ) : null}

                {showTemplates ? (
                  <div className="bg-white border-t border-slate-200 px-4 py-2 space-y-1 max-h-52 overflow-y-auto">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase text-slate-400 px-1">
                      <span>{isAr ? 'قوالب ردود سريعة' : 'Quick reply templates'}</span>
                      <button aria-label={isAr ? 'إغلاق قوالب الردود' : 'Close reply templates'} type="button" onClick={() => setShowTemplates(false)}>
                        <XMarkIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {templates.map((tpl) => (
                      <button
                        key={tpl.slash}
                        type="button"
                        onClick={() => {
                          setDraft(tpl.body);
                          setShowTemplates(false);
                          textareaRef.current?.focus();
                        }}
                        className="w-full rounded-xl px-3 py-2 text-start hover:bg-slate-50 transition"
                      >
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-[#e8f5ee] px-1.5 py-0.5 text-[11px] font-mono font-semibold text-[#18442e]">
                            {tpl.slash}
                          </span>
                          <span className="text-[12.5px] font-semibold text-slate-800">{tpl.title}</span>
                        </div>
                        <p className="m-0 mt-0.5 truncate text-[11.5px] text-slate-500">{tpl.body}</p>
                      </button>
                    ))}
                  </div>
                ) : null}

                {/* Sleek Frameless Floating Pill Composer (WhatsApp-style, no outer frame) */}
                {thread?.canPost ? (
                  <div
                    className={`px-3 sm:px-5 pt-1.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0 transition-colors ${
                      internalMode && isStaff ? 'bg-amber-50/90' : 'bg-[#f5f3ee]'
                    }`}
                  >
                    {isStaff && thread.canSeeInternal ? (
                      <div className="mb-2 flex items-center gap-2">
                        <div className="inline-flex rounded-full bg-white border border-slate-200/80 p-0.5 text-[11px] font-semibold shadow-2xs">
                          <button
                            type="button"
                            onClick={() => setInternalMode(false)}
                            className={`px-3 py-0.5 rounded-full transition ${
                              !internalMode
                                ? 'bg-[#18442e] text-white'
                                : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {{
                              buyer: isAr ? 'رد للمشتري' : 'Reply to buyer',
                              provider: isAr ? 'رد للمورد' : 'Reply to provider',
                              both: isAr ? 'رسالة للمشتري والمورد' : 'Message buyer and provider',
                              internal: isAr ? 'رسالة داخلية' : 'Internal message',
                              unknown: isAr ? 'رد في المحادثة' : 'Reply in conversation'
                            }[conversationAudience(thread.conversation)]}
                          </button>
                          <button
                            type="button"
                            onClick={() => setInternalMode(true)}
                            className={`inline-flex items-center gap-1 px-3 py-0.5 rounded-full transition ${
                              internalMode
                                ? 'bg-amber-500 text-white'
                                : 'text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            <LockClosedIcon className="h-3 w-3" />
                            <span>{isAr ? 'ملاحظة داخلية' : 'Internal note'}</span>
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {isRecording ? (
                      <div className="flex items-center justify-between gap-3 rounded-full border border-rose-200 bg-rose-50 px-4 py-2">
                        <div className="flex items-center gap-2.5">
                          <span className="h-2.5 w-2.5 rounded-full bg-rose-600 animate-ping" />
                          <span className="text-sm font-bold text-rose-700 tabular-nums">
                            {Math.floor(recordSeconds / 60)}:
                            {recordSeconds % 60 < 10 ? '0' : ''}
                            {recordSeconds % 60}
                          </span>
                          <span className="text-xs text-rose-600">
                            {isAr ? 'جاري تسجيل رسالة صوتية...' : 'Recording voice note...'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => stopVoiceRecording(false)}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                          >
                            <TrashIcon className="h-3.5 w-3.5" />
                            <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => stopVoiceRecording(true)}
                            className="inline-flex items-center gap-1 rounded-full bg-[#18442e] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#133825]"
                          >
                            <StopIcon className="h-3.5 w-3.5" />
                            <span>{isAr ? 'إرسال' : 'Send'}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={handleSend} className="flex items-center gap-2">
                        <input aria-label={isAr ? 'إرفاق ملفات' : 'Attach files'}
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept="image/*,application/pdf,text/plain,text/csv,audio/*,.docx,.xlsx"
                          className="hidden"
                          onChange={(e) => {
                            if (e.target.files?.length) addFilesToQueue(e.target.files);
                          }}
                        />

                        <div
                          className={`flex flex-1 items-center gap-1 rounded-full px-2 py-1.5 shadow-[0_1px_3px_rgba(15,23,42,0.08)] transition ${
                            internalMode && isStaff
                              ? 'bg-amber-50'
                              : 'bg-white'
                          }`}
                        >
                          <button aria-label={isAr ? 'إرفاق ملفات' : 'Attach files'}
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            title={isAr ? 'إرفاق ملفات' : 'Attach files'}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0 transition"
                          >
                            <PaperClipIcon className="h-5 w-5" />
                          </button>

                          <button aria-label={isAr ? 'إيموجي' : 'Emoji'}
                            type="button"
                            onClick={() => setShowEmoji((v) => !v)}
                            title={isAr ? 'إيموجي' : 'Emoji'}
                            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-800 shrink-0 transition"
                          >
                            <FaceSmileIcon className="h-5 w-5" />
                          </button>

                          <button aria-label={isAr ? 'قوالب ردود سريعة' : 'Quick reply templates'}
                            type="button"
                            onClick={() => setShowTemplates((v) => !v)}
                            title={isAr ? 'قوالب ردود سريعة (/)' : 'Quick reply templates (/)'}
                            className={`flex h-9 w-9 items-center justify-center rounded-full shrink-0 transition ${
                              showTemplates
                                ? 'bg-[#e8f5ee] text-[#18442e]'
                                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                            }`}
                          >
                            <BoltIcon className="h-5 w-5" />
                          </button>

                          <textarea aria-label={internalMode && isStaff ? (isAr ? 'كتابة ملاحظة داخلية' : 'Write an internal team note') : (isAr ? 'كتابة رسالة' : 'Write a message')}
                            ref={textareaRef}
                            rows={1}
                            value={draft}
                            onChange={(e) => handleDraftChange(e.target.value)}
                            onPaste={handlePaste}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                void handleSend();
                              } else if (e.key === 'ArrowUp' && !draft.trim() && !editingMsg && thread) {
                                const lastMine = [...thread.messages]
                                  .reverse()
                                  .find((m) => m.authorUserId === currentUserId && !m.deletedAt && !m.isSystemEvent);
                                if (lastMine) {
                                  e.preventDefault();
                                  setEditingMsg(lastMine);
                                  setDraft(lastMine.body);
                                }
                              }
                            }}
                            placeholder={
                              internalMode && isStaff
                                ? isAr
                                  ? 'اكتب ملاحظة داخلية لفريق Blinkera...'
                                  : 'Write an internal team note...'
                                : isAr
                                  ? 'اكتب رسالة... (أو / للقوالب)'
                                  : 'Type a message... (or / for templates)'
                            }
                            style={{
                              border: 0,
                              background: 'transparent',
                              padding: '2px 4px',
                              margin: 0,
                              boxShadow: 'none',
                              outline: 'none',
                              minHeight: '24px',
                              height: '24px',
                              resize: 'none'
                            }}
                            className="chat-composer-input flex-1 min-w-0 text-[13.5px] text-slate-900 placeholder:text-slate-400 leading-6 overflow-y-auto"
                          />

                          {draft.trim() || files.length > 0 || editingMsg ? (
                            <button
                              type="submit"
                              disabled={sending}
                              aria-label={isAr ? 'إرسال' : 'Send'}
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition disabled:opacity-50 ${
                                internalMode && isStaff
                                  ? 'bg-amber-600 hover:bg-amber-700'
                                  : 'bg-[#18442e] hover:bg-[#133825]'
                              }`}
                            >
                              <PaperAirplaneIcon className={`h-4 w-4 ${isAr ? 'rotate-180' : ''}`} />
                            </button>
                          ) : (
                            <button aria-label={isAr ? 'تسجيل رسالة صوتية' : 'Record voice note'}
                              type="button"
                              onClick={startVoiceRecording}
                              title={isAr ? 'تسجيل رسالة صوتية' : 'Record voice note'}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-[#18442e] transition"
                            >
                              <MicrophoneIcon className="h-5 w-5" />
                            </button>
                          )}
                        </div>
                      </form>
                    )}
                  </div>
                ) : (
                  <div className="bg-slate-50 border-t border-slate-200 px-4 py-3 text-center text-xs text-slate-500">
                    {isAr ? 'هذه المحادثة مغلقة حالياً للقراءة فقط.' : 'This conversation is read-only.'}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </section>

      {/* ─── RIGHT DRAWER: Responsive Slide-Over (< xl) & Docked (xl+) ── */}
      {drawerOpen && activeConv ? (
        <>
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 z-30 bg-slate-900/25 backdrop-blur-[1px] xl:hidden"
            aria-hidden
          />
          <aside
          ref={drawerRef}
          tabIndex={-1}
          role={desktopDrawer ? undefined : 'dialog'}
          aria-modal={desktopDrawer ? undefined : true}
          aria-label={isAr ? 'تفاصيل المحادثة' : 'Conversation Info'}
          className="fixed inset-y-0 end-0 z-40 flex w-full max-w-[360px] flex-col border-s border-slate-200/80 bg-white shadow-2xl xl:static xl:z-auto xl:w-[330px] xl:max-w-none xl:shrink-0 xl:shadow-none">
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100">
            <h3 className="m-0 text-sm font-bold text-slate-900">
              {isAr ? 'تفاصيل المحادثة' : 'Conversation Info'}
            </h3>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition"
              aria-label={isAr ? 'إغلاق' : 'Close'}
            >
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 border-b border-slate-100 text-[12px] font-semibold">
            {(
              [
                { key: 'overview', label: isAr ? 'نظرة عامة' : 'Overview' },
                { key: 'media', label: isAr ? 'الوسائط' : 'Media' },
                { key: 'pinned', label: isAr ? 'المهمة' : 'Saved' }
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setDrawerTab(t.key)}
                className={`py-2.5 border-b-2 transition ${
                  drawerTab === t.key
                    ? 'border-[#18442e] text-[#18442e]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {drawerTab === 'overview' ? (
              <>
                <div className="rounded-2xl bg-gradient-to-b from-[#f4f8f5] to-white border border-slate-100 p-4 text-center">
                  <div className="flex justify-center mb-2.5">
                    <ContactAvatar isAr={isAr}
                      isBlinkera={activeConv.isBlinkeraThread}
                      name={activeConv.contactName ?? activeConv.subject}
                      avatarUrl={activeConv.contactAvatarUrl}
                      size="lg"
                      online={activeOnline}
                    />
                  </div>
                  <div className="text-[15px] font-bold text-slate-900">
                    {activeConv.isBlinkeraThread
                      ? 'Blinkera'
                      : activeConv.contactName || activeConv.organizationName}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 line-clamp-2">{activeConv.subject}</div>
                </div>

                {thread?.dealContext.project ||
                thread?.dealContext.proposal ||
                thread?.dealContext.agreement ? (
                  <div className="rounded-2xl border border-emerald-900/12 bg-[#f6fbf8] p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#18442e]">
                      <BriefcaseIcon className="h-3.5 w-3.5" />
                      <span>{isAr ? 'سياق المشروع والصفقة' : 'Live Deal Context'}</span>
                    </div>
                    {thread.dealContext.project ? (
                      <div className="space-y-2">
                        <Link
                          href={`/projects/${thread.dealContext.project.id}`}
                          className="text-[13px] font-semibold text-slate-900 hover:text-[#18442e] no-underline block leading-snug"
                        >
                          {thread.dealContext.project.title} →
                        </Link>
                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                          <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 font-semibold text-slate-700">
                            {humanStatusLabel(thread.dealContext.project.status, isAr)}
                          </span>
                          {thread.dealContext.project.buyerServiceFeeStatus ? (
                            <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 font-semibold">
                              {isAr ? 'الرسوم:' : 'Fee:'} {humanStatusLabel(thread.dealContext.project.buyerServiceFeeStatus, isAr)}
                            </span>
                          ) : null}
                          {thread.dealContext.project.budget ? (
                            <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 font-medium text-slate-700">
                              {thread.dealContext.project.budget}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                    {thread.dealContext.proposal ? (
                      <div className="pt-2 border-t border-emerald-900/10 text-[11.5px] text-slate-600">
                        {isAr ? 'العرض:' : 'Proposal:'}{' '}
                        <strong>{humanStatusLabel(thread.dealContext.proposal.status, isAr)}</strong> (v
                        {thread.dealContext.proposal.currentVersion})
                      </div>
                    ) : null}
                    {thread.dealContext.agreement ? (
                      <div className="pt-2 border-t border-emerald-900/10 text-[11.5px] text-slate-600">
                        {isAr ? 'الاتفاقية:' : 'Agreement:'}{' '}
                        <strong>{humanStatusLabel(thread.dealContext.agreement.status, isAr)}</strong>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {isAr ? 'إجراءات المحادثة' : 'Thread Actions'}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateConvState(activeConv.id, { pinned: !activeConv.pinnedAt })}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        activeConv.pinnedAt
                          ? 'border-[#18442e]/30 bg-[#e8f5ee] text-[#18442e]'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <PinIcon className="h-3.5 w-3.5 rotate-45" />
                      <span>{activeConv.pinnedAt ? (isAr ? 'إلغاء التثبيت' : 'Unpin') : isAr ? 'تثبيت' : 'Pin'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateConvState(activeConv.id, { muted: !activeConv.mutedUntil })}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                        activeConv.mutedUntil
                          ? 'border-amber-300 bg-amber-50 text-amber-800'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <BellSlashIcon className="h-3.5 w-3.5" />
                      <span>{activeConv.mutedUntil ? (isAr ? 'إلغاء الكتم' : 'Unmute') : isAr ? 'كتم' : 'Mute'}</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateConvState(activeConv.id, { archived: !activeConv.archivedAt })}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                  >
                    <ArchiveBoxIcon className="h-3.5 w-3.5 text-slate-500" />
                    <span>
                      {activeConv.archivedAt
                        ? isAr ? 'إرجاع من الأرشيف' : 'Unarchive chat'
                        : isAr ? 'أرشفة المحادثة' : 'Archive chat'}
                    </span>
                  </button>
                </div>

                {isStaff ? (
                  <div className="space-y-1.5 pt-2 border-t border-slate-100">
                    <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      {isAr ? 'حالة المحادثة (Ops)' : 'Thread Status (Ops)'}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['open', 'read_only', 'closed'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => updateConvState(activeConv.id, { status: st })}
                          className={`rounded-lg py-1.5 text-[11px] font-bold uppercase border transition ${
                            activeConv.status === st
                              ? 'bg-[#18442e] text-white border-[#18442e]'
                              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {isAr ? humanStatusLabel(st, true) : st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </>
            ) : drawerTab === 'media' ? (
              <div className="space-y-4">
                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                    {isAr ? `الصور (${sharedMedia.images.length})` : `Photos (${sharedMedia.images.length})`}
                  </div>
                  {sharedMedia.images.length === 0 ? (
                    <p className="text-xs text-slate-400 m-0">{isAr ? 'لا توجد صور' : 'No shared photos'}</p>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5">
                      {sharedMedia.images.map((img) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => setLightboxUrl(img.url)}
                          className="aspect-square overflow-hidden rounded-lg border border-slate-200"
                        >
                          <img src={img.url} alt={img.fileName} className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                    {isAr
                      ? `الرسائل الصوتية (${sharedMedia.audios.length})`
                      : `Voice Notes (${sharedMedia.audios.length})`}
                  </div>
                  {sharedMedia.audios.length === 0 ? (
                    <p className="text-xs text-slate-400 m-0">{isAr ? 'لا توجد تسجيلات' : 'No voice notes'}</p>
                  ) : (
                    <div className="space-y-2">
                      {sharedMedia.audios.map((a) => (
                        <VoiceNotePlayer isAr={isAr} key={a.id} src={a.url} durationMs={a.durationMs} isMine={false} />
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                    {isAr ? `الملفات (${sharedMedia.files.length})` : `Files (${sharedMedia.files.length})`}
                  </div>
                  {sharedMedia.files.length === 0 ? (
                    <p className="text-xs text-slate-400 m-0">{isAr ? 'لا توجد ملفات' : 'No shared files'}</p>
                  ) : (
                    <div className="space-y-1.5">
                      {sharedMedia.files.map((f) => {
                        const badge = fileBadgeInfo(f.fileName);
                        return (
                          <a
                            key={f.id}
                            href={f.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2.5 rounded-xl border border-slate-200/90 px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 no-underline transition"
                          >
                            <span
                              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[9.5px] font-bold tracking-wider ${badge.cls}`}
                            >
                              {badge.ext}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-semibold text-slate-800">{f.fileName}</div>
                              <div className="text-[10.5px] text-slate-400">{formatBytes(f.sizeBytes)}</div>
                            </div>
                            <ArrowDownTrayIcon className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-400 mb-2">
                    <PinIcon className="h-3.5 w-3.5 rotate-45" />
                    <span>{isAr ? 'الرسائل المثبّتة' : 'Pinned Messages'}</span>
                  </div>
                  {!thread?.pinnedMessages.length ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-4 text-center text-xs text-slate-400">
                      {isAr ? 'لا توجد رسائل مثبّتة حالياً' : 'No pinned messages yet'}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {thread.pinnedMessages.map((pm) => (
                        <button
                          key={pm.id}
                          type="button"
                          onClick={() => jumpToMessage(pm.id)}
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-start hover:bg-slate-50"
                        >
                          <div className="text-[11px] font-semibold text-[#18442e]">{pm.authorName}</div>
                          <div className="text-xs text-slate-700 line-clamp-2 mt-0.5">{pm.body}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center gap-1 text-[11px] font-bold uppercase text-slate-400 mb-2">
                    <BookmarkIcon className="h-3.5 w-3.5" />
                    <span>{isAr ? 'الرسائل المميّزة بنجمة' : 'Starred Messages'}</span>
                  </div>
                  {starredInThread.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-4 text-center text-xs text-slate-400">
                      {isAr ? 'لا توجد رسائل مميّزة بنجمة' : 'No starred messages yet'}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {starredInThread.map((sm) => (
                        <button
                          key={sm.id}
                          type="button"
                          onClick={() => jumpToMessage(sm.id)}
                          className="w-full rounded-xl border border-slate-200 p-2.5 text-start hover:bg-slate-50"
                        >
                          <div className="text-[11px] font-semibold text-amber-700">{sm.authorName}</div>
                          <div className="text-xs text-slate-700 line-clamp-2 mt-0.5">{sm.body}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </aside>
        </>
      ) : null}

      {/* ─── WhatsApp-Exact Floating Emoji Picker + Emoji Pill + Vertical Context Menu ── */}
      {contextMenu ? (
        <div
          style={{
            left: Math.max(
              12,
              Math.min(
                contextMenu.x,
                (typeof window !== 'undefined' ? window.innerWidth : 1200) -
                  (contextMenu.showMoreEmojis ? 336 : 268)
              )
            ),
            top: Math.max(
              12,
              Math.min(
                contextMenu.y,
                (typeof window !== 'undefined' ? window.innerHeight : 800) -
                  (contextMenu.showMoreEmojis
                    ? 360
                    : contextMenu.mode === 'menu'
                      ? 410
                      : 68)
              )
            )
          }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 flex flex-col gap-1.5"
        >
          {/* Full Searchable Categorized Emoji Picker when '+' is clicked */}
          {contextMenu.showMoreEmojis ? (
            <div className="w-[min(320px,calc(100vw-24px))] rounded-2xl bg-[#1f2427]/98 backdrop-blur-md border border-white/10 shadow-2xl overflow-hidden text-white">
              <div className="flex items-center gap-1 border-b border-white/10 px-3 pt-2">
                {REACTION_EMOJI_GROUPS.map((grp) => {
                  const activeCat = (contextMenu.emojiCat ?? 'smileys') === grp.id;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() =>
                        setContextMenu((cur) => (cur ? { ...cur, emojiCat: grp.id } : null))
                      }
                      className={`px-2.5 pb-2 pt-1 text-base border-b-2 transition ${
                        activeCat
                          ? 'border-emerald-500 text-white'
                          : 'border-transparent text-white/50 hover:text-white/80'
                      }`}
                      title={emojiGroupLabel(grp, isAr)}
                    >
                      {grp.icon}
                    </button>
                  );
                })}
              </div>
              <div className="px-3 pt-2.5 pb-2">
                <div className="flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 focus-within:bg-white/15 transition">
                  <MagnifyingGlassIcon className="h-3.5 w-3.5 text-white/50 shrink-0" />
                  <input aria-label={isAr ? 'البحث عن تفاعل' : 'Search reactions'}
                    type="text"
                    value={contextMenu.emojiSearch ?? ''}
                    onChange={(e) =>
                      setContextMenu((cur) =>
                        cur ? { ...cur, emojiSearch: e.target.value } : null
                      )
                    }
                    placeholder={isAr ? 'ابحث عن تفاعل...' : 'Search reaction'}
                    className="w-full !border-0 !bg-transparent !p-0 !m-0 !min-h-0 !h-auto !shadow-none !ring-0 !outline-none text-xs text-white placeholder:text-white/45"
                    autoFocus
                  />
                </div>
              </div>
              <div className="max-h-48 overflow-y-auto px-3 pb-3">
                {(() => {
                  const q = (contextMenu.emojiSearch ?? '').trim().toLowerCase();
                  const activeGroup =
                    REACTION_EMOJI_GROUPS.find((g) => g.id === (contextMenu.emojiCat ?? 'smileys')) ??
                    REACTION_EMOJI_GROUPS[0]!;
                  const items = q
                    ? REACTION_EMOJI_GROUPS.flatMap((g) => g.items).filter(
                        (it) => it.keywords.includes(q) || it.emoji.includes(q)
                      )
                    : activeGroup.items;
                  return (
                    <>
                      <div className="text-[11px] font-semibold text-white/55 mb-1.5 px-1">
                        {q ? (isAr ? 'نتائج البحث' : 'Search results') : emojiGroupLabel(activeGroup, isAr)}
                      </div>
                      <div className="grid grid-cols-8 gap-1">
                        {items.map((it) => (
                          <button
                            key={`${it.emoji}-${it.keywords}`}
                            type="button"
                            onClick={() =>
                              runMessageAction(contextMenu.msg.id, { action: 'react', emoji: it.emoji })
                            }
                            className="h-8 w-8 rounded-lg hover:bg-white/10 text-[20px] flex items-center justify-center transition hover:scale-110"
                          >
                            {it.emoji}
                          </button>
                        ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          ) : null}

          {/* Floating Emoji Pill (hidden when full emoji picker is open) */}
          {!contextMenu.showMoreEmojis ? (
          <div className="flex items-center gap-1 rounded-full bg-[#1f2427]/95 backdrop-blur-md border border-white/10 px-2.5 py-1.5 shadow-2xl w-fit">
            {QUICK_REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => runMessageAction(contextMenu.msg.id, { action: 'react', emoji })}
                className="h-8 w-8 rounded-full hover:bg-white/10 text-[19px] flex items-center justify-center transition hover:scale-115"
              >
                {emoji}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                setContextMenu((cur) =>
                  cur ? { ...cur, showMoreEmojis: !cur.showMoreEmojis } : null
                )
              }
              className="h-7 w-7 rounded-full bg-white/10 hover:bg-white/20 text-white/80 flex items-center justify-center transition"
              aria-label={isAr ? 'المزيد من الرموز التعبيرية' : 'More emojis'}
            >
              <PlusIcon className="h-4 w-4" />
            </button>
          </div>
          ) : null}

          {/* Crisp Vertical Context Menu (only in 'menu' mode and hidden when full emoji picker is open) */}
          {contextMenu.mode === 'menu' && !contextMenu.showMoreEmojis ? (
          <div className="w-52 rounded-2xl bg-[#1f2427]/95 backdrop-blur-md border border-white/10 py-1.5 text-[13.5px] text-white/90 shadow-2xl">
            <button
              type="button"
              onClick={() => {
                setEditingMsg(null);
                setReplyingTo(contextMenu.msg);
                setContextMenu(null);
                textareaRef.current?.focus();
              }}
              className="w-full px-4 py-2 text-start hover:bg-white/10 flex items-center gap-3 transition"
            >
              <ArrowUturnLeftIcon className="h-4 w-4 text-white/70" />
              <span>{isAr ? 'رد' : 'Reply'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(contextMenu.msg.body);
                setContextMenu(null);
                showToast(isAr ? 'تم النسخ' : 'Message copied');
              }}
              className="w-full px-4 py-2 text-start hover:bg-white/10 flex items-center gap-3 transition"
            >
              <ClipboardDocumentIcon className="h-4 w-4 text-white/70" />
              <span>{isAr ? 'نسخ' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const m = contextMenu.msg;
                setContextMenu(null);
                setForwardingMsg(m);
              }}
              className="w-full px-4 py-2 text-start hover:bg-white/10 flex items-center gap-3 transition"
            >
              <ArrowUturnRightIcon className="h-4 w-4 text-white/70" />
              <span>{isAr ? 'تحويل' : 'Forward'}</span>
            </button>
            <button
              type="button"
              onClick={() => runMessageAction(contextMenu.msg.id, { action: 'pin' })}
              className="w-full px-4 py-2 text-start hover:bg-white/10 flex items-center gap-3 transition"
            >
              <PinIcon className="h-4 w-4 text-white/75 rotate-45" />
              <span>
                {contextMenu.msg.pinnedAt
                  ? isAr ? 'إلغاء التثبيت' : 'Unpin'
                  : isAr ? 'تثبيت' : 'Pin'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => runMessageAction(contextMenu.msg.id, { action: 'star' })}
              className="w-full px-4 py-2 text-start hover:bg-white/10 flex items-center gap-3 transition"
            >
              {contextMenu.msg.isStarred ? (
                <StarIconSolid className="h-4 w-4 text-amber-400" />
              ) : (
                <StarIcon className="h-4 w-4 text-white/70" />
              )}
              <span>
                {contextMenu.msg.isStarred
                  ? isAr ? 'إزالة النجمة' : 'Unstar'
                  : isAr ? 'تمييز بنجمة' : 'Star'}
              </span>
            </button>

            <div className="my-1 border-t border-white/10" />

            <button
              type="button"
              onClick={() => {
                setSelectMode(true);
                setSelectedMsgIds(new Set([contextMenu.msg.id]));
                setContextMenu(null);
              }}
              className="w-full px-4 py-2 text-start hover:bg-white/10 flex items-center gap-3 transition"
            >
              <CheckCircleIcon className="h-4 w-4 text-white/70" />
              <span>{isAr ? 'تحديد رسائل' : 'Select'}</span>
            </button>

            {contextMenu.isMine ? (
              <button
                type="button"
                onClick={() => {
                  setReplyingTo(null);
                  setEditingMsg(contextMenu.msg);
                  setDraft(contextMenu.msg.body);
                  setContextMenu(null);
                  textareaRef.current?.focus();
                }}
                className="w-full px-4 py-2 text-start hover:bg-white/10 flex items-center gap-3 transition"
              >
                <PencilIcon className="h-4 w-4 text-white/70" />
                <span>{isAr ? 'تعديل' : 'Edit'}</span>
              </button>
            ) : null}

            {contextMenu.isMine || isStaff ? (
              <>
                <div className="my-1 border-t border-white/10" />
                <button
                  type="button"
                  onClick={() => runMessageAction(contextMenu.msg.id, { action: 'delete' })}
                  className="w-full px-4 py-2 text-start hover:bg-rose-500/20 text-rose-400 flex items-center gap-3 transition"
                >
                  <TrashIcon className="h-4 w-4" />
                  <span>{isAr ? 'حذف' : 'Delete'}</span>
                </button>
              </>
            ) : null}
          </div>
          ) : null}
        </div>
      ) : null}

      {/* Image Lightbox */}
      {lightboxUrl ? (
        <div
          ref={lightboxRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label={isAr ? 'معاينة الصورة' : 'Image preview'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6 outline-none"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            type="button"
            aria-label={isAr ? 'إغلاق معاينة الصورة' : 'Close image preview'}
            onClick={() => setLightboxUrl(null)}
            className="absolute top-4 end-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
          <img
            src={lightboxUrl}
            alt={isAr ? 'معاينة' : 'Preview'}
            className="max-h-[88vh] max-w-[90vw] rounded-xl object-contain shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      ) : null}

      {/* Forward Message Modal */}
      {forwardingMsg ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => setForwardingMsg(null)}
        >
          <div
            ref={forwardRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={isAr ? 'تحويل الرسالة إلى...' : 'Forward message to...'}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-3 outline-none"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-base font-bold text-slate-900">
                {isAr ? 'تحويل الرسالة إلى...' : 'Forward message to...'}
              </h3>
              <button type="button" onClick={() => setForwardingMsg(null)} aria-label={isAr ? 'إغلاق' : 'Close'} className="text-slate-400">
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600 line-clamp-2">
              {forwardingMsg.body}
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
              {conversations
                .filter((c) => c.id !== activeId && !c.archivedAt)
                .map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={async () => {
                      const m = forwardingMsg;
                      setForwardingMsg(null);
                      await runMessageAction(m.id, {
                        action: 'forward',
                        targetConversationId: c.id
                      });
                      selectConversation(c.id);
                    }}
                    className="w-full flex items-center gap-3 py-2.5 px-2 text-start hover:bg-slate-50 rounded-lg"
                  >
                    <ContactAvatar isAr={isAr}
                      isBlinkera={c.isBlinkeraThread}
                      name={c.contactName ?? c.subject}
                      avatarUrl={c.contactAvatarUrl}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-slate-900">
                        {c.isBlinkeraThread ? 'Blinkera' : c.contactName ?? c.subject}
                      </div>
                      <div className="truncate text-xs text-slate-500">{c.subject}</div>
                    </div>
                  </button>
                ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* New Conversation Modal */}
      {showNewModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => setShowNewModal(false)}
        >
          <form
            ref={newConversationRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={isAr ? 'محادثة جديدة' : 'New conversation'}
            onSubmit={handleCreateConversation}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="m-0 text-base font-bold text-slate-900">
                {isAr ? 'محادثة جديدة' : 'New conversation'}
              </h3>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            {isStaff ? (
              <div>
                <label htmlFor={`${newConversationId}-organization`} className="block text-xs font-semibold text-slate-700 mb-1">
                  {isAr ? 'الشركة / الحساب' : 'Organization'}
                </label>
                <select
                  id={`${newConversationId}-organization`}
                  value={newOrgId}
                  onChange={(e) => setNewOrgId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
                >
                  {[
                    { kind: 'customer', label: isAr ? 'المشترون' : 'Buyers' },
                    { kind: 'provider', label: isAr ? 'الموردون' : 'Providers' }
                  ].map((group) => (
                    <optgroup key={group.kind} label={group.label}>
                      {organizations.filter((o) => o.kind === group.kind).map((o) => (
                        <option key={o.id} value={o.id}>{o.name}</option>
                      ))}
                    </optgroup>
                  ))}
                  {organizations.filter((o) => o.kind !== 'customer' && o.kind !== 'provider').map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              </div>
            ) : null}

            <div>
              <label htmlFor={`${newConversationId}-subject`} className="block text-xs font-semibold text-slate-700 mb-1">
                {isAr ? 'الموضوع' : 'Subject'}
              </label>
              <input
                id={`${newConversationId}-subject`}
                data-dialog-initial-focus
                type="text"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder={isAr ? 'مثال: استفسار عن عرض سعر أو مشروع' : 'e.g. Project inquiry or follow-up'}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor={`${newConversationId}-message`} className="block text-xs font-semibold text-slate-700 mb-1">
                {isAr ? 'الرسالة الأولى' : 'First message'}
              </label>
              <textarea
                id={`${newConversationId}-message`}
                rows={3}
                value={newInitialMessage}
                onChange={(e) => setNewInitialMessage(e.target.value)}
                placeholder={isAr ? 'اكتب رسالتك هنا...' : 'Write your message...'}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-xl bg-[#18442e] px-4 py-2 text-xs font-semibold text-white hover:bg-[#133825] disabled:opacity-50"
              >
                {creating
                  ? isAr ? 'جاري البدء...' : 'Starting...'
                  : isAr ? 'بدء المحادثة' : 'Start chat'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
