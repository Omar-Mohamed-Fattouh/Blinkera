import { headers } from 'next/headers';
import { getTranslations } from 'next-intl/server';
import { FormMessage } from '@/components/AuthShell';
import { AuthLayout } from '@/components/AuthLayout';
import { EmailVerificationForm } from '@/components/EmailVerificationForm';
import { Link } from '@/i18n/navigation';
import { getAuth } from '@/lib/server/auth';
import { resendEmailOtpAction, verifyEmailOtpAction } from '@/lib/server/auth-actions';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readPendingVerification } from '@/lib/server/pending-verification';

export async function EmailVerification({
  locale,
  path,
  query
}: {
  locale: string;
  path: '/register/check-email' | '/account/verify-email';
  query: { error?: string; notice?: string };
}) {
  const t = await getTranslations('Auth');
  const ar = locale === 'ar';
  const pending = await readPendingVerification();
  const session = await getAuth().api.getSession({ headers: await headers() });
  const email = pending?.email ?? (session && !session.user.emailVerified ? session.user.email : '');
  const intent = pending?.intent === 'provider' ? 'provider' : 'customer';

  if (!email) {
    if (session?.user.emailVerified) {
      // Rendering a server component cannot modify cookies; the account page resolves the workspace.
      await redirectLocalized('/account');
    }
    return (
      <AuthLayout
        variant="register"
        intent={intent}
        step={1}
        title={t('verifyEmailTitle')}
        lede={ar
          ? 'سجّل الدخول لإرسال كود التحقق إلى بريدك الإلكتروني، أو أنشئ حسابًا جديدًا.'
          : 'Sign in to receive a verification code by email, or create a new account.'}
      >
        <FormMessage error={query.error} notice={query.notice} />
        <div className="auth-actions auth-actions-stack">
          <Link href="/login" className="button primary auth-submit">{t('returnToSignIn')}</Link>
        </div>
        <p className="auth-switch">
          <Link href="/join">{ar ? 'إنشاء حساب جديد' : 'Create a new account'}</Link>
        </p>
      </AuthLayout>
    );
  }

  const delivery = pending?.delivery ?? 'unknown';
  const displayedEmail = ar ? `\u2066${email}\u2069` : email;
  const lede = delivery === 'failed'
    ? (ar
      ? `تعذّر إرسال كود التحقق إلى ${displayedEmail}. اطلب إرسال كود جديد.`
      : `We couldn’t send the verification code to ${displayedEmail}. Request a new code.`)
    : delivery === 'local'
      ? (ar
        ? `تم إنشاء كود التحقق للحساب ${displayedEmail} في بيئة الاختبار المحلية.`
        : `A verification code for ${displayedEmail} was created in the local test environment.`)
      : delivery === 'unknown'
        ? (ar
          ? `أدخل كود التحقق الخاص بـ ${displayedEmail}، أو اطلب إرسال كود جديد.`
          : `Enter the verification code for ${displayedEmail}, or request a new code.`)
        : (ar
          ? `تم إرسال الكود إلى ${displayedEmail}`
          : `The code was sent to ${displayedEmail}`);

  return (
    <AuthLayout variant="register" intent={intent} step={1} title={t('verifyEmailTitle')} lede={lede}>
      <FormMessage error={query.error} notice={query.notice} />
      {delivery === 'sent' ? (
        <p className="auth-notice">
          {ar
            ? 'إذا لم يصلك الكود، تحقّق من مجلد الرسائل غير المرغوب فيها.'
            : 'If you don’t see the code, check your spam folder.'}
        </p>
      ) : null}
      <EmailVerificationForm
        key={email}
        action={verifyEmailOtpAction}
        resendAction={resendEmailOtpAction}
        returnTo={path}
        email={email}
        labels={{
          otp: t('otpLabel'),
          hint: ar
            ? 'أدخل الكود المكوّن من 6 أرقام. سيتم تسجيل دخولك تلقائيًا بعد التحقق.'
            : 'Enter the 6-digit code. You will be signed in automatically after verification.',
          verify: t('verifyOtp'),
          verifying: ar ? 'جارٍ التحقق…' : 'Verifying…',
          resend: t('resendOtp'),
          resending: ar ? 'جارٍ الإرسال…' : 'Sending…'
        }}
      />
      <p className="auth-switch">
        <Link href={pending?.intent ? `/register?intent=${pending.intent}` : '/join'}>
          {ar ? 'استخدام بريد إلكتروني آخر' : 'Use a different email'}
        </Link>
      </p>
      <p className="auth-switch">
        <Link href="/login">{t('returnToSignIn')}</Link>
      </p>
    </AuthLayout>
  );
}
