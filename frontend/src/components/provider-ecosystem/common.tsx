'use client';

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode
} from 'react';
import { toast } from 'sonner';
import type * as Eco from '@blinkera/database/provider-ecosystem';
import styles from './ecosystem.module.css';
import { LoadingSkeleton } from '@/components/LoadingSkeleton';

export type EcoLocale = 'en' | 'ar';
export type Serialized<T> =
  T extends Date ? string :
  T extends Array<infer U> ? Array<Serialized<U>> :
  T extends object ? { [K in keyof T]: Serialized<T[K]> } :
  T;
export type EcoResult<K extends keyof typeof Eco> =
  (typeof Eco)[K] extends (...args: never[]) => Promise<infer R> ? Serialized<R> : never;
type EcoArgs<K extends keyof typeof Eco> =
  (typeof Eco)[K] extends (db: never, actor: never, ...args: infer A) => unknown ? A : never;

type CustomOperation =
  | 'account' | 'createProvider' | 'acceptInvitation' | 'switchOrganization'
  | 'inviteMember' | 'preview' | 'buyerOpportunities' | 'taxonomy';

type ContextValue = {
  locale: EcoLocale;
  organizationId: string | null;
  userId: string;
  t: (en: string, ar: string) => string;
  href: (path: string) => string;
  call: <K extends keyof typeof Eco>(operation: K, ...args: EcoArgs<K>) => Promise<EcoResult<K>>;
  custom: <T = unknown>(operation: CustomOperation, ...args: unknown[]) => Promise<T>;
  upload: (file: File, metadata: Record<string, unknown>) => Promise<{ id: string }>;
  post: <T = unknown>(path: string, body: Record<string, unknown>) => Promise<T>;
};

const Context = createContext<ContextValue | null>(null);

export class EcoClientError extends Error {
  constructor(message: string, public readonly field?: string) {
    super(message);
  }
}

export function errorText(error: unknown, locale: EcoLocale = 'en') {
  if (error instanceof EcoClientError) {
    if (locale === 'ar') return translateError(error.message);
    return error.message;
  }
  return locale === 'ar'
    ? 'تعذّر إكمال الطلب. تحقق من الاتصال وحاول مرة أخرى.'
    : 'The request could not be completed. Check your connection and try again.';
}

const arabicErrors: Array<[RegExp, string]> = [
  [/permission|access|forbidden/i, 'ليست لديك صلاحية لتنفيذ هذا الإجراء.'],
  [/not found/i, 'لم يتم العثور على السجل المطلوب.'],
  [/sign in/i, 'سجّل الدخول بحساب موثّق للمتابعة.'],
  [/already exists|already/i, 'هذا السجل موجود بالفعل أو تم تنفيذ هذا الإجراء من قبل.'],
  [/is required/i, 'يرجى استكمال الحقول المطلوبة.'],
  [/too many/i, 'عدد الطلبات كبير. حاول مرة أخرى بعد قليل.'],
  [/AI assistant is not configured/i, 'المساعد الذكي غير مُعد حاليًا. يمكنك متابعة تعديل ملفك يدويًا.'],
  [/file|upload|PDF/i, 'تعذّرت معالجة الملف. تحقق من نوع الملف وحجمه وحاول مرة أخرى.']
];

function translateError(message: string) {
  if (/[\u0600-\u06ff]/.test(message)) return message;
  for (const [pattern, translated] of arabicErrors) {
    if (pattern.test(message)) return `${translated} (${message})`;
  }
  return `تعذّر إكمال الطلب: ${message}`;
}

async function parseResponse<T>(response: Response): Promise<T> {
  let body: { data?: T; error?: string; field?: string } = {};
  try {
    body = await response.json() as typeof body;
  } catch {
    throw new EcoClientError('The server returned an unexpected response.');
  }
  if (!response.ok) throw new EcoClientError(body.error || 'The request failed.', body.field);
  return body.data as T;
}

export function EcoProvider({
  locale, organizationId, userId, children
}: {
  locale: EcoLocale;
  organizationId: string | null;
  userId: string;
  children: ReactNode;
}) {
  const value = useMemo<ContextValue>(() => {
    const request = async <T,>(operation: string, args: unknown[]): Promise<T> => {
      const response = await fetch('/api/provider-ecosystem', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ operation, args, ...(organizationId ? { organizationId } : {}) })
      });
      return parseResponse<T>(response);
    };
    return {
      locale,
      organizationId,
      userId,
      t: (en, ar) => locale === 'ar' ? ar : en,
      href: (path) => `/${locale}${path.startsWith('/') ? path : `/${path}`}`,
      call: (operation, ...args) => request(String(operation), args),
      custom: (operation, ...args) => request(operation, args),
      post: async (path, body) => {
        const response = await fetch(path, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ ...body, ...(organizationId ? { organizationId } : {}) })
        });
        return parseResponse(response);
      },
      upload: async (file, metadata) => {
        if (file.size > 4 * 1024 * 1024) {
          throw new EcoClientError(locale === 'ar' ? 'الحد الأقصى لحجم الملف 4 ميجابايت.' : 'The maximum file size is 4 MB.');
        }
        const form = new FormData();
        form.set('file', file);
        form.set('metadata', JSON.stringify(metadata));
        if (organizationId) form.set('organizationId', organizationId);
        return parseResponse(await fetch('/api/provider-ecosystem/files', {
          method: 'POST', body: form, credentials: 'same-origin'
        }));
      }
    };
  }, [locale, organizationId, userId]);

  return (
    <Context.Provider value={value}>
      <div className={styles.root} dir={locale === 'ar' ? 'rtl' : 'ltr'}>{children}</div>
    </Context.Provider>
  );
}

export function useEco() {
  const context = useContext(Context);
  if (!context) throw new Error('EcoProvider is missing.');
  return context;
}

export function useEcoData<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const { locale } = useEco();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  const sequence = useRef(0);

  useEffect(() => {
    loaderRef.current = loader;
  });

  const reload = useCallback(async () => {
    const current = ++sequence.current;
    try {
      const result = await loaderRef.current();
      if (current === sequence.current) {
        setData(result);
        setError(null);
      }
    } catch (err) {
      if (current === sequence.current) setError(errorText(err, locale));
    } finally {
      if (current === sequence.current) setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setLoading(true);
      void reload();
    }, 0);
    return () => {
      clearTimeout(timer);
      sequence.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, ...deps]);

  return { data, error, loading, reload, setData };
}

export function useEcoAction() {
  const { locale } = useEco();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async <T,>(
    action: () => Promise<T>,
    success?: string
  ): Promise<{ ok: true; data: T } | { ok: false }> => {
    if (running.current) return { ok: false };
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      const data = await action();
      if (success) toast.success(success);
      return { ok: true, data };
    } catch (err) {
      const message = errorText(err, locale);
      setError(message);
      toast.error(message);
      return { ok: false };
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [locale]);
  return { busy, error, setError, run };
}

export function Section({
  title, description, actions, children, id
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <section className={styles.section} id={id}>
      <div className={styles.sectionHead}>
        <div>
          <h2>{title}</h2>
          {description ? <p className={styles.muted}>{description}</p> : null}
        </div>
        {actions ? <div className={styles.actions}>{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className={styles.empty}>{children}</div>;
}

export function LoadState({
  loading, error, retry
}: {
  loading?: boolean;
  error?: string | null;
  retry?: () => unknown;
}) {
  const { t } = useEco();
  if (error) {
    return (
      <div className={styles.error} role="alert">
        <span>{error}</span>
        {retry ? <button type="button" className={styles.button} onClick={() => void retry()}>{t('Try again', 'إعادة المحاولة')}</button> : null}
      </div>
    );
  }
  if (loading) return <LoadingSkeleton label={t('Loading…', 'جارٍ التحميل…')} />;
  return null;
}

const statusArabic: Record<string, string> = {
  active: 'نشط', restricted: 'مقيّد', suspended: 'موقوف',
  not_submitted: 'لم يُقدّم', submitted: 'تم التقديم', under_review: 'قيد المراجعة',
  verified: 'موثّق', rejected: 'مرفوض', expired: 'منتهي الصلاحية',
  requires_renewal: 'يحتاج إلى تجديد', provider_reported: 'مُصرّح به من المورد',
  platform_verified: 'موثّق من المنصة', client_confirmed: 'مؤكّد من العميل',
  eligible: 'مؤهل', potential: 'مؤهل محتملًا — يحتاج إلى توضيح', ineligible: 'غير مؤهل',
  draft: 'مسودة', listed: 'منشور', public: 'عام', private: 'خاص', shared: 'مُشارك',
  accepted: 'مقبول', shortlisted: 'ضمن القائمة المختصرة', withdrawn: 'مسحوب',
  open: 'مفتوح', closed: 'مغلق', cancelled: 'ملغى', completed: 'مكتمل',
  pending: 'قيد الانتظار', paid: 'مدفوع', unpaid: 'غير مدفوع',
  recorded: 'مسجّل', published: 'منشور', hidden: 'مخفي', removed: 'محذوف',
  fresh: 'حديث', aging: 'يحتاج إلى مراجعة', stale: 'قديم', unknown: 'غير محدد',
  available: 'متاح', limited: 'توفر محدود', fully_booked: 'محجوز بالكامل',
  unavailable: 'غير متاح', quotations_only: 'طلبات عروض الأسعار فقط',
  resolved: 'تمت المعالجة', answered: 'تم الرد', applied: 'تم التطبيق',
  dismissed: 'تم التجاهل', superseded: 'مستبدل', covered: 'مشمول بالاشتراك',
  pass: 'مستوفى', fail: 'غير مستوفى', satisfied: 'مستوفى', failed: 'غير مستوفى',
  missing: 'معلومات ناقصة', met: 'مستوفى', unmet: 'غير مستوفى',
  owner: 'المالك', admin: 'مسؤول', member: 'عضو', finance: 'المالية',
  provider_reported_source: 'المورد', ai_assisted: 'بمساعدة الذكاء الاصطناعي',
  document_extraction: 'مستخرج من مستند', operations_correction: 'تصحيح من فريق العمليات',
  completed_engagement: 'تعاون مكتمل', none: 'لا يوجد', requested: 'مطلوب',
  renewed: 'تم التجديد', buyer_review: 'مراجعة المشتري', provider_review: 'مراجعة المورد',
  awaiting_review: 'بانتظار المراجعة', in_progress: 'قيد التنفيذ', disputed: 'محل نزاع',
  void: 'ملغى', overdue: 'متأخر', flagged: 'محل ملاحظة'
};

export function statusLabel(value: string | null | undefined, locale: EcoLocale): string {
  if (!value) return locale === 'ar' ? 'غير محدد' : 'Not specified';
  if (locale === 'ar' && statusArabic[value]) return statusArabic[value]!;
  const text = value.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function Status({ value }: { value: string | null | undefined }) {
  const { locale } = useEco();
  const positive = ['verified', 'platform_verified', 'client_confirmed', 'eligible', 'active', 'accepted', 'completed', 'paid', 'recorded', 'published', 'listed', 'fresh', 'available'];
  const negative = ['rejected', 'ineligible', 'suspended', 'expired', 'cancelled', 'removed', 'failed'];
  const warning = ['potential', 'requires_renewal', 'restricted', 'stale', 'aging', 'pending', 'submitted', 'under_review'];
  const tone = value && positive.includes(value) ? styles.positive
    : value && negative.includes(value) ? styles.negative
    : value && warning.includes(value) ? styles.warning : '';
  return <span className={`${styles.status} ${tone}`}>{statusLabel(value, locale)}</span>;
}

export function formatDate(value: string | Date | null | undefined, locale: EcoLocale): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const dateOnly = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    year: 'numeric', month: 'short', day: 'numeric',
    ...(dateOnly ? { timeZone: 'UTC' } : {})
  }).format(date);
}

export function fileUrl(id: string) {
  return `/api/provider-ecosystem/files/${encodeURIComponent(id)}`;
}

/** Readable rendering for structured explanations and audit details. */
export function Details({ value }: { value: unknown }) {
  const { t, locale } = useEco();
  if (value === null || value === undefined || value === '') return <span className={styles.muted}>—</span>;
  if (typeof value === 'boolean') return <span>{value ? t('Yes', 'نعم') : t('No', 'لا')}</span>;
  if (typeof value === 'string' || typeof value === 'number') {
    return <span className={styles.prewrap}>{String(value)}</span>;
  }
  if (Array.isArray(value)) {
    if (!value.length) return <span className={styles.muted}>—</span>;
    return (
      <ul className={styles.detailList}>
        {value.map((item, index) => <li key={index}><Details value={item} /></li>)}
      </ul>
    );
  }
  return (
    <dl className={styles.details}>
      {Object.entries(value as Record<string, unknown>)
        .filter(([, v]) => v !== null && v !== undefined && v !== '')
        .map(([key, v]) => (
          <div key={key}>
            <dt>{detailLabels[key] ? detailLabels[key]![locale === 'ar' ? 1 : 0] : key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ')}</dt>
            <dd><Details value={v} /></dd>
          </div>
        ))}
    </dl>
  );
}

const detailLabels: Record<string, [string, string]> = {
  label: ['Item', 'البند'], title: ['Title', 'العنوان'], name: ['Name', 'الاسم'],
  description: ['Description', 'الوصف'], status: ['Status', 'الحالة'],
  reason: ['Reason', 'السبب'], score: ['Score', 'النتيجة'], weight: ['Weight', 'الوزن'],
  max: ['Maximum', 'الحد الأقصى'], points: ['Points', 'النقاط'],
  explanation: ['Explanation', 'التفسير'], detail: ['Details', 'التفاصيل'],
  verified: ['Verified', 'موثّق'], source: ['Source', 'المصدر'],
  id: ['Reference', 'المرجع'], type: ['Type', 'النوع'], value: ['Value', 'القيمة'],
  en: ['English', 'الإنجليزية'], ar: ['Arabic', 'العربية'],
  message: ['Message', 'الرسالة'], field: ['Field', 'الحقل'],
  changedFields: ['Changed fields', 'الحقول المعدلة'],
  entity: ['Section', 'القسم'], entityType: ['Section', 'القسم'],
  entityId: ['Record', 'السجل'], requirement: ['Requirement', 'المتطلب'],
  evidence: ['Evidence', 'الدليل'], severity: ['Severity', 'درجة الأهمية']
};

export { styles };
