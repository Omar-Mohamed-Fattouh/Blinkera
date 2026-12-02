'use server';

import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { APIError } from 'better-auth/api';
import { EmailDeliveryNotConfiguredError } from '@blinkera/auth';
import {
  createOrganizationFormSchema,
  invitationFormSchema,
  invitationIdSchema,
  isInviteRoleAllowedForOrganizationKind,
  loginFormSchema,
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
    await redirectWithMessage(
      `/register?intent=${parsed.data.intent}`,
      'error',
      failureMessage(error, 'The account could not be created.')
    );
  }

  await redirectLocalized(`/register/check-email?intent=${parsed.data.intent}`);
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
    await redirectWithMessage(loginPath, 'error', failureMessage(error, 'The email or password is incorrect.'));
  }

  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) {
    await redirectLocalized(nextPath ?? '/account');
    throw new Error('Missing session after sign-in.');
  }

  const destination = await resolvePostAuthDestination({
    userId: session.user.id,
    emailVerified: Boolean(session.user.emailVerified),
    activeOrganizationId: session.session.activeOrganizationId,
    preferredPath: nextPath
  });
  await redirectLocalized(destination);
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
    await getAuth().api.requestPasswordReset({
      body: {
        email: parsed.data.email,
        redirectTo: '/account/password/reset'
      },
      headers: await headers()
    });
  } catch (error) {
    await redirectWithMessage('/account/password', 'error', failureMessage(
      error,
      'Password reset is unavailable. Check the email delivery configuration.'
    ));
  }

  await redirectWithMessage(
    '/account/password',
    'notice',
    'If an account exists for that email, a password reset message has been created.'
  );
}

export async function resetPasswordAction(formData: FormData) {
  const parsed = passwordResetSchema.safeParse({
    token: formString(formData, 'token'),
    password: formString(formData, 'password'),
    confirmPassword: formString(formData, 'confirmPassword')
  });
  if (!parsed.success) {
    await redirectWithMessage('/account/password/reset', 'error', parsed.error.issues[0]?.message ?? 'Check the new password and try again.');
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
