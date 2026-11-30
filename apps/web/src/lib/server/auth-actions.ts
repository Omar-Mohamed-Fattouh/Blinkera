'use server';

import { headers } from 'next/headers';
import { redirectLocalized, redirectWithMessage } from './locale-redirect';
import { APIError } from 'better-auth/api';
import { EmailDeliveryNotConfiguredError } from '@blinkera/auth';
import {
  createOrganizationFormSchema,
  invitationFormSchema,
  invitationIdSchema,
  loginFormSchema,
  passwordResetRequestSchema,
  passwordResetSchema,
  registerFormSchema,
  safeInvitationPath,
  safeWorkspacePath
} from '@blinkera/contracts/auth';
import { parseDatabaseEnvironment, devEmailOutboxEnabled } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { organization } from '@blinkera/database/schema';
import { eq } from 'drizzle-orm';
import { workspaceHomeForKind } from '@/components/workspace';
import { getAuth } from './auth';
import { logServerError } from './logger';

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

export async function registerAction(formData: FormData) {
  const parsed = registerFormSchema.safeParse({
    name: formString(formData, 'name'),
    email: formString(formData, 'email'),
    password: formString(formData, 'password'),
    confirmPassword: formString(formData, 'confirmPassword')
  });
  if (!parsed.success) {
    await redirectWithMessage('/register', 'error', parsed.error.issues[0]?.message ?? 'Check the account details and try again.');
    throw new Error('Invalid form input.');
  }

  try {
    await getAuth().api.signUpEmail({
      body: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
        callbackURL: '/account'
      },
      headers: await headers()
    });
  } catch (error) {
    await redirectWithMessage('/register', 'error', failureMessage(error, 'The account could not be created.'));
  }

  const delivery = devEmailOutboxEnabled(process.env) ? 'outbox' : 'pending';
  await redirectLocalized(`/register/check-email?delivery=${delivery}`);
}

export async function signInAction(formData: FormData) {
  const nextPath = safeInvitationPath(formString(formData, 'next'));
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

  await redirectLocalized(nextPath ?? '/account');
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
  const parsed = createOrganizationFormSchema.safeParse({
    name: formString(formData, 'name'),
    slug: formString(formData, 'slug'),
    kind: formString(formData, 'kind')
  });
  if (!parsed.success) {
    await redirectWithMessage('/organizations/new', 'error', parsed.error.issues[0]?.message ?? 'Check the organization details and try again.');
    throw new Error('Invalid form input.');
  }

  try {
    const created = await getAuth().api.createOrganization({
      body: {
        name: parsed.data.name,
        slug: parsed.data.slug
      },
      headers: await headers()
    });
    if (created?.id) {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      await database
        .update(organization)
        .set({ kind: parsed.data.kind })
        .where(eq(organization.id, created.id));
      await getAuth().api.setActiveOrganization({
        body: { organizationId: created.id },
        headers: await headers()
      });
      await redirectLocalized(workspaceHomeForKind(parsed.data.kind));
    }
  } catch (error) {
    await redirectWithMessage('/organizations/new', 'error', failureMessage(error, 'The organization could not be created.'));
  }

  await redirectLocalized('/account');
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
  const parsed = invitationFormSchema.safeParse({
    email: formString(formData, 'email'),
    role: formString(formData, 'role')
  });
  if (!parsed.success) {
    await redirectWithMessage('/account', 'error', parsed.error.issues[0]?.message ?? 'Check the invitation and try again.');
    throw new Error('Invalid form input.');
  }

  try {
    await getAuth().api.createInvitation({
      body: {
        email: parsed.data.email,
        role: parsed.data.role
      },
      headers: await headers()
    });
  } catch (error) {
    await redirectWithMessage('/account', 'error', failureMessage(error, 'The invitation could not be created.'));
  }

  await redirectWithMessage('/account', 'notice', 'Invitation created. It is delivered only through the configured email channel.');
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
