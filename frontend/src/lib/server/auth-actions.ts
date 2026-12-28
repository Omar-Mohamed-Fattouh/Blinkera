'use server';

import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { APIError } from 'better-auth/api';
import { captureVerificationDelivery, EmailDeliveryNotConfiguredError } from '@blinkera/auth';
import {
  createOrganizationFormSchema,
  emailOtpResendSchema,
  emailOtpVerifySchema,
  invitationFormSchema,
  invitationIdSchema,
  isInviteRoleAllowedForOrganizationKind,
  loginFormSchema,
  passwordResetOtpSchema,
  passwordResetRequestSchema,
  passwordResetSchema,
  registerFormSchema,
  safePostAuthPath,
  safeWorkspacePath,
  signupIntentSchema
} from '@blinkera/contracts/auth';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { authorizeOrganizationAction, listUserOrganizations } from '@blinkera/database/access';
import { ensureWelcomeConversationForOrganization } from '@blinkera/database/conversations';
import {
  removeOrganizationMember,
  transferOrganizationOwnership
} from '@blinkera/database/membership';
import { organization, session as authSession, user } from '@blinkera/database/schema';
import { eq } from 'drizzle-orm';
import { workspaceHomeForKind } from '@/components/workspace';
import { getAuth } from './auth';
import { logServerError } from './logger';
import { resolvePostAuthDestination } from './post-auth-routing';
import {
  clearSignupIntent,
  organizationPathForIntent,
  readSignupIntent,
  writeSignupIntent
} from './signup-intent';
import { readActiveOrganization, readVerifiedAccount } from './organization-session';
import { readProviderEntry } from './provider-entry';
import {
  clearPendingVerification,
  readPendingVerification,
  writePendingVerification,
  type PendingVerification
} from './pending-verification';

// The incoming request does not contain cookies issued during this server action.
async function sessionAfterAuthentication(responseHeaders: Headers) {
  const requestHeaders = new Headers(await headers());
  const issued = responseHeaders.getSetCookie();
  if (issued.length) {
    const cookies = new Map<string, string>();
    for (const part of (requestHeaders.get('cookie') ?? '').split(';')) {
      const separator = part.indexOf('=');
      if (separator > 0) cookies.set(part.slice(0, separator).trim(), part.slice(separator + 1).trim());
    }
    for (const cookie of issued) {
      const pair = cookie.split(';')[0] ?? '';
      const separator = pair.indexOf('=');
      if (separator > 0) cookies.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim());
    }
    requestHeaders.set('cookie', [...cookies].map(([name, value]) => `${name}=${value}`).join('; '));
  }
  return getAuth().api.getSession({ headers: requestHeaders });
}

function normalizeOtp(value: string): string {
  return value.trim().replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}



function failureMessage(error: unknown, fallback: string): string {
  if (error instanceof EmailDeliveryNotConfiguredError) {
    return 'We couldn’t send the email right now. Please try again later.';
  }
  if (error instanceof APIError) {
    const code = error.body && typeof error.body === 'object' && 'code' in error.body
      ? String(error.body.code)
      : '';
    if (code === 'EMAIL_NOT_VERIFIED') {
      return 'Verify your email before signing in.';
    }
    if (code === 'INVALID_EMAIL_OR_PASSWORD') {
      return 'The email or password is incorrect.';
    }
    if (code === 'USER_ALREADY_EXISTS' || code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') {
      return 'An account with that email already exists. Sign in instead.';
    }
    if (code === 'INVALID_TOKEN' || code === 'TOKEN_EXPIRED') {
      return 'This link is invalid or has expired.';
    }
    if (code === 'INVALID_OTP' || code === 'OTP_EXPIRED') {
      return 'That code is invalid or has expired. Request a new one.';
    }
    if (code === 'TOO_MANY_ATTEMPTS') {
      return 'Too many attempts. Request a new code and try again.';
    }
    if (code === 'AUTH_RATE_LIMITED' || error.statusCode === 429) {
      return 'Too many attempts. Please wait a few minutes and try again.';
    }
    if (code === 'ORGANIZATION_ALREADY_EXISTS' || code === 'ORGANIZATION_EXISTS' || /slug/i.test(error.message)) {
      return 'That public slug is already taken. Choose another.';
    }
  }
  if (error instanceof Error && error.message === 'Authentication environment variables are missing or invalid.') {
    logServerError('auth.configuration_invalid', 'auth-action', error);
    return 'Account access is temporarily unavailable. Please try again later.';
  }
  if (!(error instanceof APIError)) {
    logServerError('auth.action_failed', 'auth-action', error);
  }
  return fallback;
}

export async function selectSignupIntentAction(formData: FormData) {
  const parsed = signupIntentSchema.safeParse(formString(formData, 'intent'));
  if (!parsed.success) {
    await redirectWithMessage('/join', 'error', 'Choose whether you are starting a business or offering supply.');
    throw new Error('Invalid signup intent.');
  }
  if (parsed.data === 'provider') {
    const providerEntry = await readProviderEntry();
    if (providerEntry) {
      await writeSignupIntent(parsed.data);
      await redirectLocalized(providerEntry.href);
    }
  }
  await writeSignupIntent(parsed.data);
  await redirectLocalized(`/register?intent=${parsed.data}`);
}

function authDatabase() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

async function findUserByEmail(email: string) {
  const [found] = await authDatabase().select().from(user).where(eq(user.email, email.toLowerCase())).limit(1);
  return found;
}

async function continuePendingVerification(input: {
  email: string;
  intent: PendingVerification['intent'];
  next?: string | null;
  delivery: PendingVerification['delivery'];
  path?: string;
}): Promise<never> {
  await writePendingVerification({
    email: input.email,
    intent: input.intent,
    next: input.next ?? null,
    delivery: input.delivery
  });
  return redirectLocalized(input.path ?? '/register/check-email');
}

export async function registerAction(formData: FormData) {
  const intentFromForm = signupIntentSchema.safeParse(formString(formData, 'intent'));
  const intent = intentFromForm.success ? intentFromForm.data : await readSignupIntent();
  if (!intent) {
    await redirectLocalized('/join');
    throw new Error('Signup intent required.');
  }

  const parsed = registerFormSchema.safeParse({
    name: formString(formData, 'name'),
    email: formString(formData, 'email'),
    password: formString(formData, 'password'),
    confirmPassword: formString(formData, 'confirmPassword'),
    intent
  });
  if (!parsed.success) {
    await redirectWithMessage(
      `/register?intent=${intent}`,
      'error',
      parsed.error.issues[0]?.message ?? 'Check the account details and try again.'
    );
    throw new Error('Invalid form input.');
  }

  const email = parsed.data.email.trim().toLowerCase();
  let delivery: PendingVerification['delivery'] = 'unknown';
  let existingVerified = false;

  try {
    const auth = getAuth();
    const requestHeaders = await headers();
    let existing = await findUserByEmail(email);

    if (!existing) {
      const signup = await captureVerificationDelivery(email, () => auth.api.signUpEmail({
        body: {
          name: parsed.data.name,
          email,
          password: parsed.data.password,
          callbackURL: organizationPathForIntent(parsed.data.intent)
        },
        headers: requestHeaders
      }));
      if (!signup.ok) {
        const error = signup.error;
        const code = error instanceof APIError && error.body && typeof error.body === 'object' && 'code' in error.body
          ? String(error.body.code)
          : '';
        if (code !== 'USER_ALREADY_EXISTS' && code !== 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') {
          throw error;
        }
        existing = await findUserByEmail(email);
        if (!existing) throw error;
      } else {
        const created = await findUserByEmail(email);
        if (!created) throw new Error('Registered account could not be found.');
        // Better Auth returns a synthetic user when another request registered the same email.
        if (created.id === signup.value.user.id) {
          delivery = signup.delivery ?? 'failed';
        } else {
          existing = created;
        }
      }
    }

    if (existing) {
      if (existing.emailVerified) {
        existingVerified = true;
      } else {
        const resent = await captureVerificationDelivery(email, () => auth.api.sendVerificationOTP({
          body: { email, type: 'email-verification' },
          headers: requestHeaders
        }));
        if (!resent.ok) {
          unstable_rethrow(resent.error);
          logServerError('auth.verification_email_failed', 'auth-action', resent.error);
        }
        delivery = resent.delivery ?? 'failed';
      }
    }
  } catch (error) {
    unstable_rethrow(error);
    await redirectWithMessage(
      `/register?intent=${parsed.data.intent}`,
      'error',
      failureMessage(error, 'The account could not be created.')
    );
    throw error;
  }

  if (existingVerified) {
    await redirectWithMessage(
      `/register?intent=${parsed.data.intent}`,
      'error',
      'An account with that email already exists. Sign in instead.'
    );
    return;
  }

  await writeSignupIntent(parsed.data.intent);
  await continuePendingVerification({ email, intent: parsed.data.intent, delivery });
}

export async function signInAction(formData: FormData) {
  const nextPath = safePostAuthPath(formString(formData, 'next'));
  const parsed = loginFormSchema.safeParse({
    email: formString(formData, 'email'),
    password: formString(formData, 'password')
  });
  if (!parsed.success) {
    await redirectWithMessage(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login', 'error', 'Check the email and password and try again.');
    throw new Error('Invalid form input.');
  }

  let authenticationHeaders = new Headers();
  try {
    const auth = getAuth();
    const requestHeaders = await headers();
    const captured = await captureVerificationDelivery(parsed.data.email, () => auth.api.signInEmail({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
        callbackURL: nextPath ?? '/account'
      },
      headers: requestHeaders,
      returnHeaders: true
    }));
    if (!captured.ok) {
      const error = captured.error;
      if (
        error instanceof APIError
        && error.body
        && typeof error.body === 'object'
        && 'code' in error.body
        && String(error.body.code) === 'EMAIL_NOT_VERIFIED'
      ) {
        const pending = await readPendingVerification();
        const email = parsed.data.email.trim().toLowerCase();
        await continuePendingVerification({
          email,
          intent: pending?.email === email ? pending.intent : await readSignupIntent(),
          next: nextPath,
          delivery: captured.delivery ?? 'failed',
          path: '/account/verify-email'
        });
      }
      throw error;
    }
    authenticationHeaders = captured.value.headers;
  } catch (error) {
    unstable_rethrow(error);
    const loginPath = nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';
    const message = failureMessage(error, 'The email or password is incorrect.');
    await redirectWithMessage(loginPath, 'error', message);
  }

  const session = await sessionAfterAuthentication(authenticationHeaders);
  if (!session) {
    await redirectLocalized(nextPath ?? '/account');
    throw new Error('Missing session after sign-in.');
  }

  if (!session.user.emailVerified) {
    await continuePendingVerification({
      email: session.user.email,
      intent: await readSignupIntent(),
      next: nextPath,
      delivery: 'unknown',
      path: '/account/verify-email'
    });
    return;
  }

  await clearPendingVerification();

  const destination = await resolvePostAuthDestination({
    userId: session.user.id,
    emailVerified: Boolean(session.user.emailVerified),
    activeOrganizationId: session.session.activeOrganizationId,
    preferredPath: nextPath
  });
  await redirectLocalized(destination);
}

async function verificationContext(formData: FormData): Promise<PendingVerification | 'conflict' | null> {
  const displayed = formString(formData, 'verificationEmail').trim().toLowerCase();
  let context = await readPendingVerification();
  if (!context) {
    const current = await getAuth().api.getSession({ headers: await headers() });
    const email = current && !current.user.emailVerified ? current.user.email.toLowerCase() : '';
    if (!email) return null;
    context = {
      email,
      intent: await readSignupIntent(),
      next: null,
      delivery: 'unknown',
      expiresAt: Date.now() + 60 * 60 * 1000
    };
  }
  if (displayed && displayed !== context.email) return 'conflict';
  return context;
}

export async function verifyEmailOtpAction(formData: FormData) {
  const returnTo = formString(formData, 'returnTo');
  const verifyPath = returnTo.startsWith('/register/check-email')
    ? '/register/check-email'
    : '/account/verify-email';
  const context = await verificationContext(formData);
  if (!context) {
    await redirectWithMessage(verifyPath, 'error', 'Your verification session has expired. Sign in to receive a new code.');
    return;
  }
  if (context === 'conflict') {
    await redirectWithMessage(verifyPath, 'error', 'A different email is now awaiting verification. Enter the code sent to the email shown here.');
    return;
  }

  const parsed = emailOtpVerifySchema.safeParse({
    email: context.email,
    otp: normalizeOtp(formString(formData, 'otp'))
  });
  if (!parsed.success) {
    await redirectWithMessage(verifyPath, 'error', 'Enter the 6-digit code from your email.');
    throw new Error('Invalid form input.');
  }

  let authenticationHeaders = new Headers();
  let verifiedUserId = '';
  try {
    const result = await getAuth().api.verifyEmailOTP({
      body: {
        email: parsed.data.email,
        otp: parsed.data.otp
      },
      headers: await headers(),
      returnHeaders: true
    });
    authenticationHeaders = result.headers;
    verifiedUserId = result.response.user.id;
  } catch (error) {
    unstable_rethrow(error);
    await redirectWithMessage(
      verifyPath,
      'error',
      failureMessage(error, 'The verification code could not be accepted.')
    );
    return;
  }

  const session = await sessionAfterAuthentication(authenticationHeaders);
  if (
    !session
    || session.user.id !== verifiedUserId
    || !session.user.emailVerified
    || session.user.email.toLowerCase() !== context.email
  ) {
    await redirectWithMessage('/login', 'notice', 'Email verified. Sign in to continue.');
    return;
  }

  if (context.intent) {
    await writeSignupIntent(context.intent);
  }

  const database = authDatabase();
  const organizations = await listUserOrganizations(database, { userId: session.user.id });
  const activeOrganization =
    organizations.find((item) => item.kind === 'platform')
    ?? organizations.find((item) => item.id === session.session.activeOrganizationId)
    ?? organizations.find((item) => item.kind === context.intent)
    ?? organizations[0];
  if (activeOrganization) {
    await database.update(authSession)
      .set({ activeOrganizationId: activeOrganization.id })
      .where(eq(authSession.id, session.session.id));
  }

  const destination = await resolvePostAuthDestination({
    userId: session.user.id,
    emailVerified: true,
    activeOrganizationId: activeOrganization?.id ?? null,
    preferredPath: context.next
  });
  await clearPendingVerification();
  await redirectWithMessage(destination, 'notice', 'Email verified.');
}

export async function resendEmailOtpAction(formData: FormData) {
  const returnTo = formString(formData, 'returnTo');
  if (returnTo.startsWith('/account/password')) {
    const parsed = emailOtpResendSchema.safeParse({
      email: formString(formData, 'email'),
      purpose: 'forget-password'
    });
    if (!parsed.success) {
      await redirectWithMessage('/account/password', 'error', 'Enter the email address for the account.');
      return;
    }
    try {
      await getAuth().api.requestPasswordResetEmailOTP({
        body: { email: parsed.data.email },
        headers: await headers()
      });
    } catch (error) {
      unstable_rethrow(error);
      await redirectWithMessage(
        `/account/password?email=${encodeURIComponent(parsed.data.email)}`,
        'error',
        failureMessage(error, 'A new code could not be sent. Check email delivery configuration.')
      );
    }
    await redirectWithMessage(
      `/account/password?email=${encodeURIComponent(parsed.data.email)}`,
      'notice',
      'If an account exists for that email, a new 6-digit code was sent.'
    );
    return;
  }

  const verifyPath = returnTo.startsWith('/register/check-email')
    ? '/register/check-email'
    : '/account/verify-email';
  const context = await verificationContext(formData);
  if (!context) {
    await redirectWithMessage(verifyPath, 'error', 'Your verification session has expired. Sign in to receive a new code.');
    return;
  }
  if (context === 'conflict') {
    await redirectWithMessage(verifyPath, 'error', 'A different email is now awaiting verification. Enter the code sent to the email shown here.');
    return;
  }

  const existing = await findUserByEmail(context.email);
  if (existing?.emailVerified) {
    await clearPendingVerification();
    await redirectWithMessage('/login', 'notice', 'Email verified. Sign in to continue.');
    return;
  }

  const auth = getAuth();
  const requestHeaders = await headers();
  const result = await captureVerificationDelivery(context.email, () => auth.api.sendVerificationOTP({
    body: { email: context.email, type: 'email-verification' },
    headers: requestHeaders
  }));
  if (!result.ok) {
    unstable_rethrow(result.error);
    logServerError('auth.verification_email_failed', 'auth-action', result.error);
  }
  const delivery = result.delivery ?? 'failed';
  await writePendingVerification({
    email: context.email,
    intent: context.intent,
    next: context.next,
    delivery
  });

  if (delivery === 'failed') {
    await redirectWithMessage(verifyPath, 'error', 'We couldn’t send the email right now. Please try again later.');
    return;
  }
  if (delivery === 'local') {
    await redirectLocalized(verifyPath);
    return;
  }
  await redirectWithMessage(verifyPath, 'notice', 'A new verification code was sent.');
}

export async function signOutAction() {
  try {
    await getAuth().api.signOut({
      headers: await headers()
    });
    await clearPendingVerification();
  } catch (error) {
    await redirectWithMessage('/account', 'error', failureMessage(error, 'Sign out could not be completed.'));
  }
  await redirectLocalized('/');
}

export async function requestPasswordResetAction(formData: FormData) {
  const parsed = passwordResetRequestSchema.safeParse({
    email: formString(formData, 'email')
  });
  if (!parsed.success) {
    await redirectWithMessage('/account/password', 'error', 'Enter the email address for the account.');
    throw new Error('Invalid form input.');
  }

  try {
    await getAuth().api.requestPasswordResetEmailOTP({
      body: { email: parsed.data.email },
      headers: await headers()
    });
  } catch (error) {
    await redirectWithMessage('/account/password', 'error', failureMessage(
      error,
      'Password reset is unavailable. Check the email delivery configuration.'
    ));
  }

  await redirectWithMessage(
    `/account/password/reset?email=${encodeURIComponent(parsed.data.email)}`,
    'notice',
    'If an account exists for that email, a 6-digit reset code was sent.'
  );
}

export async function resetPasswordAction(formData: FormData) {
  const otpAttempt = passwordResetOtpSchema.safeParse({
    email: formString(formData, 'email'),
    otp: formString(formData, 'otp'),
    password: formString(formData, 'password'),
    confirmPassword: formString(formData, 'confirmPassword')
  });
  if (otpAttempt.success) {
    try {
      await getAuth().api.resetPasswordEmailOTP({
        body: {
          email: otpAttempt.data.email,
          otp: otpAttempt.data.otp,
          password: otpAttempt.data.password
        },
        headers: await headers()
      });
    } catch (error) {
      await redirectWithMessage(
        `/account/password/reset?email=${encodeURIComponent(otpAttempt.data.email)}`,
        'error',
        failureMessage(error, 'The password could not be reset.')
      );
    }
    await redirectWithMessage('/login', 'notice', 'Password updated. Sign in with the new password.');
    return;
  }

  // Legacy link-token path (still supported if an old email link is opened).
  const parsed = passwordResetSchema.safeParse({
    token: formString(formData, 'token'),
    password: formString(formData, 'password'),
    confirmPassword: formString(formData, 'confirmPassword')
  });
  if (!parsed.success) {
    await redirectWithMessage(
      '/account/password/reset',
      'error',
      otpAttempt.error.issues[0]?.message
        ?? parsed.error.issues[0]?.message
        ?? 'Check the code and new password and try again.'
    );
    throw new Error('Invalid form input.');
  }

  try {
    await getAuth().api.resetPassword({
      body: {
        token: parsed.data.token,
        newPassword: parsed.data.password
      },
      headers: await headers()
    });
  } catch (error) {
    await redirectWithMessage(
      `/account/password/reset?token=${encodeURIComponent(parsed.data.token)}`,
      'error',
      failureMessage(error, 'The password could not be reset.')
    );
  }

  await redirectWithMessage('/login', 'notice', 'Password updated. Sign in with the new password.');
}

export async function createOrganizationAction(formData: FormData) {
  const intent = await readSignupIntent();
  const submittedKind = formString(formData, 'kind');
  const preferredKind =
    submittedKind === 'provider' || submittedKind === 'customer'
      ? submittedKind
      : intent === 'provider' ? 'provider' : 'customer';
  const requestedNext = safeWorkspacePath(formString(formData, 'next'));
  const formPath = requestedNext
    ? `/organizations/new?kind=${preferredKind}&next=${encodeURIComponent(requestedNext)}`
    : `/organizations/new?kind=${preferredKind}`;
  const parsed = createOrganizationFormSchema.safeParse({
    name: formString(formData, 'name'),
    slug: formString(formData, 'slug'),
    kind: preferredKind
  });
  if (!parsed.success) {
    await redirectWithMessage(formPath, 'error', parsed.error.issues[0]?.message ?? 'Check the organization details and try again.');
    throw new Error('Invalid form input.');
  }

  const requestHeaders = await headers();
  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  let organizationId: string | null = null;

  try {
    const created = await getAuth().api.createOrganization({
      body: {
        name: parsed.data.name,
        slug: parsed.data.slug
      },
      headers: requestHeaders
    });
    organizationId = created?.id ?? null;
  } catch (error) {
    unstable_rethrow(error);
    const session = await getAuth().api.getSession({ headers: requestHeaders });
    if (session?.user.id) {
      const owned = await listUserOrganizations(database, { userId: session.user.id });
      const existing = owned.find((row) =>
        row.slug === parsed.data.slug &&
        row.role.split(',').map((role) => role.trim()).includes('owner') &&
        row.kind !== 'platform' &&
        (row.kind === parsed.data.kind || (row.kind === 'customer' && parsed.data.kind === 'provider'))
      );
      if (existing) {
        organizationId = existing.id;
      }
    }
    if (!organizationId) {
      await redirectWithMessage(
        formPath,
        'error',
        failureMessage(error, 'The organization could not be created.')
      );
    }
  }

  if (!organizationId) {
    await redirectWithMessage(formPath, 'error', 'The organization could not be created.');
  }

  await database
    .update(organization)
    .set({ kind: parsed.data.kind })
    .where(eq(organization.id, organizationId!));
  await getAuth().api.setActiveOrganization({
    body: { organizationId: organizationId! },
    headers: requestHeaders
  });
  await clearSignupIntent();

  // Send the platform's localized welcome message to the new organization's inbox.
  try {
    const currentSession = await getAuth().api.getSession({ headers: requestHeaders });
    if (currentSession?.user?.id) {
      const { getLocale } = await import('next-intl/server');
      const locale = await getLocale().catch(() => 'en');
      await ensureWelcomeConversationForOrganization(database, {
        userId: currentSession.user.id,
        organizationId: organizationId!,
        locale
      });
    }
  } catch {
    // Non-blocking: inbox also ensures the welcome thread on first visit.
  }

  const nextPath = requestedNext
    ?? (parsed.data.kind === 'customer'
      ? '/projects/new'
      : parsed.data.kind === 'provider'
        ? '/provider'
        : workspaceHomeForKind(parsed.data.kind));
  await redirectLocalized(nextPath);
}

export async function setActiveOrganizationAction(formData: FormData) {
  const organizationId = formString(formData, 'organizationId');
  const nextPath = safeWorkspacePath(formString(formData, 'next')) ?? '/account';
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(organizationId)) {
    await redirectWithMessage('/account', 'error', 'Choose a valid organization.');
  }

  try {
    await getAuth().api.setActiveOrganization({
      body: { organizationId },
      headers: await headers()
    });
  } catch (error) {
    await redirectWithMessage('/account', 'error', failureMessage(error, 'The active organization could not be changed.'));
  }

  await redirectLocalized(nextPath);
}

export async function inviteMemberAction(formData: FormData) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectWithMessage('/login', 'error', 'flash.signInRequired');
    return;
  }

  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectWithMessage('/account', 'error', 'flash.organizationRequired');
    return;
  }

  const parsed = invitationFormSchema.safeParse({
    email: formString(formData, 'email'),
    role: formString(formData, 'role')
  });
  if (!parsed.success) {
    await redirectWithMessage('/account', 'error', 'flash.invitationInvalid');
    return;
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const membership = await authorizeOrganizationAction(db, {
    userId: access.userId,
    organizationId: active.organizationId,
    permission: 'member:invite'
  });
  if (!membership) {
    await redirectWithMessage('/account', 'error', 'flash.invitationForbidden');
    return;
  }

  if (!isInviteRoleAllowedForOrganizationKind(membership.kind, parsed.data.role)) {
    await redirectWithMessage('/account', 'error', 'flash.invitationRoleForbidden');
    return;
  }

  try {
    await getAuth().api.createInvitation({
      body: {
        email: parsed.data.email,
        role: parsed.data.role,
        organizationId: active.organizationId
      },
      headers: await headers()
    });
  } catch (error) {
    await redirectWithMessage(
      '/account',
      'error',
      failureMessage(error, 'flash.invitationFailed')
    );
    return;
  }

  await redirectWithMessage('/account', 'notice', 'flash.invitationCreated');
}

export async function removeOrganizationMemberAction(formData: FormData) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectWithMessage('/login', 'error', 'flash.signInRequired');
    return;
  }

  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectWithMessage('/account', 'error', 'flash.organizationRequired');
    return;
  }

  const memberId = formString(formData, 'memberId');
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(memberId)) {
    await redirectWithMessage('/account', 'error', 'flash.memberRemoveInvalid');
    return;
  }

  try {
    const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await removeOrganizationMember(db, {
      userId: access.userId,
      organizationId: active.organizationId,
      memberId
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/account', 'error', 'flash.memberRemoveForbidden');
      return;
    }
    if (result.status === 'last_owner') {
      await redirectWithMessage('/account', 'error', 'flash.memberRemoveLastOwner');
      return;
    }
    if (result.status === 'cannot_remove_owner') {
      await redirectWithMessage('/account', 'error', 'flash.memberRemoveOwnerDenied');
      return;
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/account', 'error', 'flash.memberRemoveMissing');
      return;
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('membership.remove_failed', 'account', error);
    await redirectWithMessage('/account', 'error', 'flash.memberRemoveFailed');
    return;
  }

  await redirectWithMessage('/account', 'notice', 'flash.memberRemoved');
}

export async function transferOrganizationOwnershipAction(formData: FormData) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectWithMessage('/login', 'error', 'flash.signInRequired');
    return;
  }

  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectWithMessage('/account', 'error', 'flash.organizationRequired');
    return;
  }

  const memberId = formString(formData, 'memberId');
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(memberId)) {
    await redirectWithMessage('/account', 'error', 'flash.ownershipTransferInvalid');
    return;
  }

  try {
    const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await transferOrganizationOwnership(db, {
      userId: access.userId,
      organizationId: active.organizationId,
      targetMemberId: memberId,
      demoteActorToAdmin: true
    });
    if (result.status === 'forbidden') {
      await redirectWithMessage('/account', 'error', 'flash.ownershipTransferForbidden');
      return;
    }
    if (result.status === 'not_found') {
      await redirectWithMessage('/account', 'error', 'flash.ownershipTransferMissing');
      return;
    }
    if (result.status === 'already_owner') {
      await redirectWithMessage('/account', 'error', 'flash.ownershipTransferAlready');
      return;
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('membership.transfer_failed', 'account', error);
    await redirectWithMessage('/account', 'error', 'flash.ownershipTransferFailed');
    return;
  }

  await redirectWithMessage('/account', 'notice', 'flash.ownershipTransferred');
}

export async function acceptInvitationAction(formData: FormData) {
  const invitationId = invitationIdSchema.safeParse(formString(formData, 'invitationId'));
  if (!invitationId.success) {
    await redirectWithMessage('/account', 'error', 'This invitation link is not valid.');
    throw new Error('Invalid invitation id.');
  }

  try {
    await getAuth().api.acceptInvitation({
      body: { invitationId: invitationId.data },
      headers: await headers()
    });
  } catch (error) {
    await redirectWithMessage(
      `/organizations/invitations/${invitationId.data}`,
      'error',
      failureMessage(error, 'The invitation could not be accepted. Sign in with the invited email address.')
    );
  }

  await redirectLocalized('/account');
}
