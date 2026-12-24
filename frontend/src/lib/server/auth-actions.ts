'use server';

import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { APIError } from 'better-auth/api';
import { EmailDeliveryNotConfiguredError } from '@blinkera/auth';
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
import { organization } from '@blinkera/database/schema';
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

function formString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}



function failureMessage(error: unknown, fallback: string): string {
  if (error instanceof EmailDeliveryNotConfiguredError) {
    return 'Email delivery is not configured, so this account action cannot be completed.';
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
    if (code === 'ORGANIZATION_ALREADY_EXISTS' || code === 'ORGANIZATION_EXISTS' || /slug/i.test(error.message)) {
      return 'That public slug is already taken. Choose another.';
    }
  }
  if (error instanceof Error && error.message === 'Authentication environment variables are missing or invalid.') {
    logServerError('auth.configuration_invalid', 'auth-action', error);
    return 'Account access is not configured in this environment.';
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
  await writeSignupIntent(parsed.data);
  await redirectLocalized(`/register?intent=${parsed.data}`);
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

  await writeSignupIntent(parsed.data.intent);

  try {
    await getAuth().api.signUpEmail({
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        callbackURL: organizationPathForIntent(parsed.data.intent)
      },
      headers: await headers()
    });
  } catch (error) {
    unstable_rethrow(error);
    const alreadyExists = error instanceof APIError
      && error.body
      && typeof error.body === 'object'
      && 'code' in error.body
      && (String(error.body.code) === 'USER_ALREADY_EXISTS'
        || String(error.body.code) === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL');
    if (alreadyExists) {
      // Account exists but may still need verification — resend OTP instead of a dead-end.
      try {
        await getAuth().api.sendVerificationOTP({
          body: {
            email: parsed.data.email,
            type: 'email-verification'
          },
          headers: await headers()
        });
        await redirectLocalized(
          `/register/check-email?intent=${parsed.data.intent}&email=${encodeURIComponent(parsed.data.email)}&notice=${encodeURIComponent('Account already exists. We sent a new verification code.')}`
        );
      } catch (resendError) {
        unstable_rethrow(resendError);
        await redirectWithMessage(
          `/register?intent=${parsed.data.intent}`,
          'error',
          failureMessage(resendError, 'An account with that email already exists. Sign in or request a new code.')
        );
      }
    }
    await redirectWithMessage(
      `/register?intent=${parsed.data.intent}`,
      'error',
      failureMessage(error, 'The account could not be created.')
    );
  }

  await redirectLocalized(
    `/register/check-email?intent=${parsed.data.intent}&email=${encodeURIComponent(parsed.data.email)}`
  );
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

  try {
    await getAuth().api.signInEmail({
      body: {
        email: parsed.data.email,
        password: parsed.data.password,
        callbackURL: nextPath ?? '/account'
      },
      headers: await headers()
    });
  } catch (error) {
    const loginPath = nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : '/login';
    const message = failureMessage(error, 'The email or password is incorrect.');
    if (
      error instanceof APIError
      && error.body
      && typeof error.body === 'object'
      && 'code' in error.body
      && String(error.body.code) === 'EMAIL_NOT_VERIFIED'
    ) {
      await redirectWithMessage(
        `/account/verify-email?email=${encodeURIComponent(parsed.data.email)}`,
        'error',
        message
      );
    }
    await redirectWithMessage(loginPath, 'error', message);
  }

  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) {
    await redirectLocalized(nextPath ?? '/account');
    throw new Error('Missing session after sign-in.');
  }

  if (!session.user.emailVerified) {
    await redirectLocalized(`/account/verify-email?email=${encodeURIComponent(session.user.email)}`);
  }

  const destination = await resolvePostAuthDestination({
    userId: session.user.id,
    emailVerified: Boolean(session.user.emailVerified),
    activeOrganizationId: session.session.activeOrganizationId,
    preferredPath: nextPath
  });
  await redirectLocalized(destination);
}

export async function verifyEmailOtpAction(formData: FormData) {
  const returnTo = formString(formData, 'returnTo');
  const verifyPath = returnTo.startsWith('/register/check-email')
    ? '/register/check-email'
    : '/account/verify-email';
  const parsed = emailOtpVerifySchema.safeParse({
    email: formString(formData, 'email'),
    otp: formString(formData, 'otp')
  });
  if (!parsed.success) {
    await redirectWithMessage(
      `${verifyPath}?email=${encodeURIComponent(formString(formData, 'email'))}`,
      'error',
      parsed.error.issues[0]?.message ?? 'Enter your email and the 6-digit code.'
    );
    throw new Error('Invalid form input.');
  }

  try {
    await getAuth().api.verifyEmailOTP({
      body: {
        email: parsed.data.email,
        otp: parsed.data.otp
      },
      headers: await headers()
    });
  } catch (error) {
    await redirectWithMessage(
      `${verifyPath}?email=${encodeURIComponent(parsed.data.email)}`,
      'error',
      failureMessage(error, 'The verification code could not be accepted.')
    );
  }

  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) {
    await redirectWithMessage('/login', 'notice', 'Email verified. Sign in to continue.');
    return;
  }

  const destination = await resolvePostAuthDestination({
    userId: session.user.id,
    emailVerified: Boolean(session.user.emailVerified),
    activeOrganizationId: session.session.activeOrganizationId
  });
  await redirectWithMessage(destination, 'notice', 'Email verified.');
}

export async function resendEmailOtpAction(formData: FormData) {
  const returnTo = formString(formData, 'returnTo');
  const verifyPath = returnTo.startsWith('/register/check-email')
    ? '/register/check-email'
    : returnTo.startsWith('/account/password')
      ? '/account/password'
      : '/account/verify-email';
  const parsed = emailOtpResendSchema.safeParse({
    email: formString(formData, 'email'),
    purpose: formString(formData, 'purpose') || 'email-verification'
  });
  if (!parsed.success) {
    await redirectWithMessage(
      `${verifyPath}?email=${encodeURIComponent(formString(formData, 'email'))}`,
      'error',
      'Enter the email address for the account.'
    );
    throw new Error('Invalid form input.');
  }

  try {
    if (parsed.data.purpose === 'forget-password') {
      await getAuth().api.requestPasswordResetEmailOTP({
        body: { email: parsed.data.email },
        headers: await headers()
      });
    } else {
      await getAuth().api.sendVerificationOTP({
        body: {
          email: parsed.data.email,
          type: 'email-verification'
        },
        headers: await headers()
      });
    }
  } catch (error) {
    await redirectWithMessage(
      `${verifyPath}?email=${encodeURIComponent(parsed.data.email)}`,
      'error',
      failureMessage(error, 'A new code could not be sent. Check email delivery configuration.')
    );
  }

  await redirectWithMessage(
    `${verifyPath}?email=${encodeURIComponent(parsed.data.email)}`,
    'notice',
    'If an account exists for that email, a new 6-digit code was sent.'
  );
}

export async function signOutAction() {
  try {
    await getAuth().api.signOut({
      headers: await headers()
    });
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
  const preferredKind =
    formString(formData, 'kind') === 'provider' || intent === 'provider' ? 'provider' : 'customer';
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
      const existing = owned.find((row) => row.slug === parsed.data.slug);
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
