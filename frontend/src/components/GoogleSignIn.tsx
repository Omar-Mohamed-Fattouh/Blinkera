'use client';

import { useEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/navigation';
import styles from './GoogleSignIn.module.css';

type CredentialResponse = { credential?: string };

type GoogleIdentity = {
  initialize(config: {
    client_id: string;
    callback: (response: CredentialResponse) => void;
    nonce: string;
    auto_select: boolean;
    ux_mode: 'popup';
  }): void;
  renderButton(parent: HTMLElement, options: {
    type: 'standard';
    theme: 'outline';
    size: 'large';
    text: 'signin_with' | 'signup_with' | 'continue_with';
    shape: 'rectangular';
    logo_alignment: 'center';
    width: number;
    locale: string;
  }): void;
};

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: GoogleIdentity;
      };
    };
  }
}

let googleScript: Promise<GoogleIdentity> | null = null;

function loadGoogleIdentity(locale: string): Promise<GoogleIdentity> {
  const loaded = window.google?.accounts?.id;
  if (loaded) return Promise.resolve(loaded);
  if (googleScript) return googleScript;

  googleScript = new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://accounts.google.com/gsi/client?hl=${encodeURIComponent(locale)}`;
    script.async = true;
    script.defer = true;

    const finish = (error?: Error) => {
      window.clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      const identity = window.google?.accounts?.id;
      if (!error && identity) {
        resolve(identity);
        return;
      }
      script.remove();
      googleScript = null;
      reject(error ?? new Error('Google Identity Services did not load.'));
    };
    const timer = window.setTimeout(() => finish(new Error('Google Identity Services timed out.')), 15_000);
    script.onload = () => finish();
    script.onerror = () => finish(new Error('Google Identity Services did not load.'));
    document.head.appendChild(script);
  });
  return googleScript;
}

type Challenge = { clientId: string; nonce: string };
let pendingChallenge: Promise<Challenge> | null = null;

function requestChallenge(): Promise<Challenge> {
  if (pendingChallenge) return pendingChallenge;
  pendingChallenge = (async () => {
    const response = await fetch('/api/auth/google/challenge', {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store'
    });
    if (!response.ok) throw new Error('Google challenge unavailable.');
    const challenge = await response.json() as { clientId?: unknown; nonce?: unknown };
    if (typeof challenge.clientId !== 'string' || typeof challenge.nonce !== 'string') {
      throw new Error('Google challenge invalid.');
    }
    return { clientId: challenge.clientId, nonce: challenge.nonce };
  })().finally(() => {
    pendingChallenge = null;
  });
  return pendingChallenge;
}

const english = {
  divider: 'or with email',
  loading: 'Loading Google sign-in…',
  submitting: 'Signing in with Google…',
  linking: 'Linking your Google account…',
  success: 'Signed in with Google. Redirecting…',
  linked: 'Your Google account is now linked.',
  loadError: 'Google sign-in could not be loaded. Check your connection or use your email and password.',
  generic: 'Google sign-in failed. Please try again.',
  retry: 'Try again',
  linkSettings: 'Sign in to link Google',
  verify: 'Verify your email',
  errors: {
    GOOGLE_INVALID_TOKEN: 'Google sign-in could not be verified. Please try again.',
    GOOGLE_TOKEN_EXPIRED: 'Your Google sign-in request has expired. Please try again.',
    GOOGLE_INVALID_NONCE: 'Your Google sign-in request has expired. Please try again.',
    GOOGLE_EMAIL_UNVERIFIED: 'Verify your Google email address before signing in.',
    GOOGLE_LOCAL_EMAIL_UNVERIFIED: 'An account with this email already exists. Verify that account using your email code, then try Google again.',
    GOOGLE_LINK_REQUIRED: 'An account with this email already exists. Sign in with your password, then link Google from your account settings.',
    GOOGLE_ACCOUNT_CONFLICT: 'This email or Google account is already linked to another sign-in. Use your existing sign-in method.',
    GOOGLE_SESSION_MISMATCH: 'This Google account does not match the Blinkera account currently signed in.',
    GOOGLE_REAUTH_REQUIRED: 'Sign out and sign in again before linking your Google account.',
    GOOGLE_SIGN_IN_REQUIRED: 'Sign in to your Blinkera account before linking Google.',
    GOOGLE_RATE_LIMITED: 'Too many attempts. Please wait a few minutes and try again.',
    GOOGLE_UNAVAILABLE: 'Google sign-in is temporarily unavailable. Please try again later.'
  } as Record<string, string>
};

const arabic: typeof english = {
  divider: 'أو باستخدام البريد الإلكتروني',
  loading: 'جارٍ تحميل تسجيل الدخول باستخدام Google…',
  submitting: 'جارٍ تسجيل الدخول باستخدام Google…',
  linking: 'جارٍ ربط حساب Google…',
  success: 'تم تسجيل الدخول باستخدام Google. جارٍ تحويلك…',
  linked: 'تم ربط حساب Google بنجاح.',
  loadError: 'تعذر تحميل تسجيل الدخول باستخدام Google. تحقق من اتصالك أو استخدم البريد الإلكتروني وكلمة المرور.',
  generic: 'تعذر تسجيل الدخول باستخدام Google. حاول مرة أخرى.',
  retry: 'حاول مرة أخرى',
  linkSettings: 'سجّل الدخول لربط Google',
  verify: 'تأكيد البريد الإلكتروني',
  errors: {
    GOOGLE_INVALID_TOKEN: 'تعذر التحقق من تسجيل الدخول باستخدام Google. حاول مرة أخرى.',
    GOOGLE_TOKEN_EXPIRED: 'انتهت صلاحية طلب تسجيل الدخول باستخدام Google. حاول مرة أخرى.',
    GOOGLE_INVALID_NONCE: 'انتهت صلاحية طلب تسجيل الدخول باستخدام Google. حاول مرة أخرى.',
    GOOGLE_EMAIL_UNVERIFIED: 'أكّد بريدك الإلكتروني في Google قبل تسجيل الدخول.',
    GOOGLE_LOCAL_EMAIL_UNVERIFIED: 'يوجد حساب بهذا البريد الإلكتروني. أكّد هذا الحساب باستخدام الرمز المرسل إلى بريدك، ثم حاول مرة أخرى.',
    GOOGLE_LINK_REQUIRED: 'يوجد حساب بهذا البريد الإلكتروني. سجّل الدخول بكلمة المرور، ثم اربط Google من إعدادات حسابك.',
    GOOGLE_ACCOUNT_CONFLICT: 'هذا البريد الإلكتروني أو حساب Google مرتبط بطريقة تسجيل دخول أخرى. استخدم طريقة تسجيل الدخول الحالية.',
    GOOGLE_SESSION_MISMATCH: 'حساب Google هذا لا يطابق حساب Blinkera المسجّل دخوله حاليًا.',
    GOOGLE_REAUTH_REQUIRED: 'سجّل الخروج ثم سجّل الدخول مرة أخرى قبل ربط حساب Google.',
    GOOGLE_SIGN_IN_REQUIRED: 'سجّل الدخول إلى حساب Blinkera قبل ربط Google.',
    GOOGLE_RATE_LIMITED: 'محاولات كثيرة جدًا. انتظر بضع دقائق ثم حاول مرة أخرى.',
    GOOGLE_UNAVAILABLE: 'تسجيل الدخول باستخدام Google غير متاح مؤقتًا. حاول مرة أخرى لاحقًا.'
  }
};

type State = 'loading' | 'ready' | 'submitting' | 'success' | 'unavailable';

export function GoogleSignIn({
  locale,
  variant = 'signin',
  nextPath = null,
  intent
}: {
  locale: string;
  variant?: 'signin' | 'signup' | 'link';
  nextPath?: string | null;
  intent?: 'customer' | 'provider';
}) {
  const text = locale === 'ar' ? arabic : english;
  const containerRef = useRef<HTMLDivElement>(null);
  const submittingRef = useRef(false);
  const [state, setState] = useState<State>('loading');
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let refreshTimer: number | undefined;
    const container = containerRef.current;

    async function submit(response: CredentialResponse) {
      if (cancelled || submittingRef.current) return;
      submittingRef.current = true;
      window.clearTimeout(refreshTimer);
      setError(null);

      if (!response.credential) {
        submittingRef.current = false;
        setError({ code: 'GOOGLE_INVALID_TOKEN', message: (locale === 'ar' ? arabic : english).errors.GOOGLE_INVALID_TOKEN! });
        setAttempt((value) => value + 1);
        return;
      }

      setState('submitting');
      const copy = locale === 'ar' ? arabic : english;
      try {
        const result = await fetch('/api/auth/sign-in/google', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idToken: response.credential,
            mode: variant === 'link' ? 'link' : 'signin',
            ...(nextPath ? { next: nextPath } : {}),
            ...(intent ? { intent } : {})
          })
        });
        const body = await result.json().catch(() => null) as {
          success?: boolean;
          destination?: string;
          code?: string;
        } | null;
        if (!result.ok || !body?.success || typeof body.destination !== 'string'
          || !body.destination.startsWith('/') || body.destination.startsWith('//')) {
          const code = body?.code ?? 'GOOGLE_SIGN_IN_FAILED';
          if (!cancelled) {
            setError({ code, message: copy.errors[code] ?? copy.generic });
            submittingRef.current = false;
            setAttempt((value) => value + 1);
          }
          return;
        }
        if (cancelled) return;
        setState('success');
        const prefix = locale === 'ar' ? 'ar' : 'en';
        window.location.assign(body.destination === '/' ? `/${prefix}` : `/${prefix}${body.destination}`);
      } catch {
        if (!cancelled) {
          setError({ code: 'GOOGLE_SIGN_IN_FAILED', message: copy.generic });
          submittingRef.current = false;
          setAttempt((value) => value + 1);
        }
      }
    }

    async function initialize() {
      setState('loading');
      try {
        const [identity, challenge] = await Promise.all([loadGoogleIdentity(locale), requestChallenge()]);
        if (cancelled || !container) return;

        identity.initialize({
          client_id: challenge.clientId,
          callback: (response) => { void submit(response); },
          nonce: challenge.nonce,
          auto_select: false,
          ux_mode: 'popup'
        });

        let renderedWidth = 0;
        const render = () => {
          if (cancelled || submittingRef.current) return;
          const measured = container.getBoundingClientRect().width
            || container.parentElement?.parentElement?.getBoundingClientRect().width
            || 0;
          const available = Math.floor(measured);
          const width = Math.max(200, Math.min(400, available || 320));
          if (width === renderedWidth) return;
          renderedWidth = width;
          container.replaceChildren();
          identity.renderButton(container, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: variant === 'signup' ? 'signup_with' : variant === 'link' ? 'continue_with' : 'signin_with',
            shape: 'rectangular',
            logo_alignment: 'center',
            width,
            locale
          });
        };
        render();
        observer = new ResizeObserver(render);
        observer.observe(container);
        refreshTimer = window.setTimeout(() => {
          if (!cancelled && !submittingRef.current) setAttempt((value) => value + 1);
        }, 8 * 60 * 1000);
        setState('ready');
      } catch {
        if (!cancelled) {
          setState('unavailable');
          setError({
            code: 'GOOGLE_LOAD_FAILED',
            message: (locale === 'ar' ? arabic : english).loadError
          });
        }
      }
    }

    void initialize();
    return () => {
      cancelled = true;
      observer?.disconnect();
      window.clearTimeout(refreshTimer);
      container?.replaceChildren();
    };
  }, [attempt, intent, locale, nextPath, variant]);

  const busy = state === 'submitting' || state === 'success';

  return (
    <div className={styles.wrapper} aria-busy={state === 'loading' || state === 'submitting'}>
      <div className={styles.buttonArea}>
        <div
          className={`${styles.localizedButton} ${busy || state === 'unavailable' ? styles.hidden : ''} ${state === 'loading' ? styles.pending : ''}`}
          dir={locale === 'ar' ? 'rtl' : 'ltr'}
        >
          <span className={styles.localizedLabel} aria-hidden="true">
            <svg viewBox="0 0 48 48" width="20" height="20" focusable="false">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-11.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            <span>
              {locale === 'ar'
                ? (variant === 'signup' ? 'إنشاء حساب باستخدام Google' : variant === 'link' ? 'ربط حساب Google' : 'تسجيل الدخول باستخدام Google')
                : (variant === 'signup' ? 'Sign up with Google' : variant === 'link' ? 'Link Google account' : 'Sign in with Google')}
            </span>
          </span>
          <div ref={containerRef} className={styles.button} />
        </div>
        {state === 'submitting' ? (
          <p className={styles.status} role="status">{variant === 'link' ? text.linking : text.submitting}</p>
        ) : null}
        {state === 'success' ? (
          <p className={`${styles.status} ${styles.success}`} role="status">
            {variant === 'link' ? text.linked : text.success}
          </p>
        ) : null}
      </div>
      {state === 'loading' ? <p className={styles.status} role="status">{text.loading}</p> : null}
      {error ? (
        <div className={styles.error} role="alert">
          {error.message}
          {error.code === 'GOOGLE_LOAD_FAILED' ? (
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.retry}
                onClick={() => {
                  setError(null);
                  setAttempt((value) => value + 1);
                }}
              >
                {text.retry}
              </button>
            </div>
          ) : null}
          {error.code === 'GOOGLE_LINK_REQUIRED' ? (
            <div className={styles.actions}>
              <Link href="/login?next=%2Faccount%2Fpreferences">{text.linkSettings}</Link>
            </div>
          ) : null}
          {error.code === 'GOOGLE_LOCAL_EMAIL_UNVERIFIED' ? (
            <div className={styles.actions}>
              <Link href="/account/verify-email">{text.verify}</Link>
            </div>
          ) : null}
        </div>
      ) : null}
      {variant !== 'link' ? <div className={styles.divider}><span>{text.divider}</span></div> : null}
    </div>
  );
}
