import { z } from 'zod';

const emailSchema = z.email().trim().max(254);
const passwordSchema = z.string().min(12, 'Use at least 12 characters.').max(128, 'Use at most 128 characters.');
const organizationSlugSchema = z.string().trim().min(3).max(48).regex(
  /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  'Use lowercase letters, numbers, and single hyphens.'
);

export const signupIntentSchema = z.enum(['customer', 'provider']);
export type SignupIntent = z.infer<typeof signupIntentSchema>;

export const registerFormSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(80, 'Keep the name under 80 characters.'),
  email: emailSchema,
  password: passwordSchema,
  confirmPassword: z.string(),
  intent: signupIntentSchema
}).strict().refine((value) => value.password === value.confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords do not match.'
});

export const loginFormSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128)
}).strict();

export const passwordResetRequestSchema = z.object({
  email: emailSchema
}).strict();

export const passwordResetSchema = z.object({
  token: z.string().trim().min(8).max(256),
  password: passwordSchema,
  confirmPassword: z.string()
}).strict().refine((value) => value.password === value.confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords do not match.'
});

const otpCodeSchema = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from your email.');

export const emailOtpVerifySchema = z.object({
  email: emailSchema,
  otp: otpCodeSchema
}).strict();

export const emailOtpResendSchema = z.object({
  email: emailSchema,
  purpose: z.enum(['email-verification', 'forget-password']).default('email-verification')
}).strict();

export const passwordResetOtpSchema = z.object({
  email: emailSchema,
  otp: otpCodeSchema,
  password: passwordSchema,
  confirmPassword: z.string()
}).strict().refine((value) => value.password === value.confirmPassword, {
  path: ['confirmPassword'],
  message: 'Passwords do not match.'
});

export const createOrganizationFormSchema = z.object({
  name: z.string().trim().min(2, 'Enter an organization name.').max(80),
  slug: organizationSlugSchema,
  kind: z.enum(['customer', 'provider'])
}).strict();

export function safeWorkspacePath(value: string | undefined): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//')) {
    return null;
  }

  const [pathname, search = ''] = value.split('?');
  if (pathname === '/organizations/new') {
    if (!search) {
      return '/organizations/new';
    }
    const params = new URLSearchParams(search);
    const kind = params.get('kind');
    const confirmTenant = params.get('confirmTenant');
    const keys = [...params.keys()].sort();
    if (!(kind === 'customer' || kind === 'provider')) {
      return null;
    }
    if (keys.length === 1 && keys[0] === 'kind') {
      return `/organizations/new?kind=${kind}`;
    }
    if (
      confirmTenant === '1'
      && keys.length === 2
      && keys[0] === 'confirmTenant'
      && keys[1] === 'kind'
    ) {
      return `/organizations/new?kind=${kind}&confirmTenant=1`;
    }
    return null;
  }

  const allowed = [
    '/',
    '/about',
    '/account',
    '/account/company-profile',
    '/account/finance',
    '/billing',
    '/billing/success',
    '/billing/cancel',
    '/account/password',
    '/account/password/reset',
    '/account/preferences',
    '/account/profile',
    '/account/verify-email',
    '/admin',
    '/admin/commerce',
    '/admin/opportunities',
    '/admin/platform',
    '/admin/proposals',
    '/admin/verification',
    '/agreements',
    '/blinkera-ceo',
    '/clarifications',
    '/contact',
    '/discover',
    '/faq',
    '/finance',
    '/for-buyers',
    '/for-providers',
    '/how-it-works',
    '/intake',
    '/join',
    '/login',
    '/messages',
    '/negotiations',
    '/notifications',
    '/ops',
    '/ops/audit',
    '/ops/inbox',
    '/opportunities',
    '/platform',
    '/privacy',
    '/projects',
    '/projects/new',
    '/proposals',
    '/provider',
    '/provider/documents',
    '/provider/onboarding',
    '/provider/overview',
    '/provider/portfolio',
    '/provider/recommendations',
    '/providers',
    '/recommendations',
    '/register',
    '/register/check-email',
    '/start',
    '/support',
    '/support/new',
    '/terms'
  ];
  if (allowed.includes(pathname) && !search) {
    return pathname;
  }

  // Safe dynamic workspace detail paths (UUID / opaque id segments only).
  const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
  const slug = '[a-z0-9]+(?:-[a-z0-9]+)*';
  const dynamicExact = new RegExp(
    `^(?:/projects/${uuid}|/projects/${uuid}/edit|/projects/${uuid}/pay|/admin/opportunities/${uuid}|/admin/proposals/${uuid}|/messages/${uuid}|/opportunities/${uuid}|/proposals/${uuid}|/negotiations/${uuid}|/agreements/${uuid}|/discover/${uuid}|/discover/${uuid}/blueprint|/support/${uuid}|/finance/policies/${uuid}|/transactions/${uuid}|/disputes/${uuid}|/providers/${slug})$`,
    'i'
  );
  if (!search && dynamicExact.test(pathname)) {
    return pathname;
  }

  // Preserve discovery → project continuity across org creation / login.
  // `search` is the query without a leading `?` (from split).
  if (pathname === '/projects/new' && search) {
    const params = new URLSearchParams(search);
    const keys = [...params.keys()];
    if (keys.length === 1 && keys[0] === 'fromDiscovery') {
      const sessionId = params.get('fromDiscovery') ?? '';
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
        return `/projects/new?fromDiscovery=${sessionId}`;
      }
    }
  }

  return null;
}

export function safePostAuthPath(value: string | undefined): string | null {
  return safeInvitationPath(value) ?? safeWorkspacePath(value);
}

/** Roles that can be invited into a customer/provider organization. */
export const tenantInviteRoles = ['admin', 'member'] as const;
/** Extra seats only valid on the platform organization. */
export const platformInviteRoles = ['admin', 'member', 'finance', 'support'] as const;

export type TenantInviteRole = (typeof tenantInviteRoles)[number];
export type PlatformInviteRole = (typeof platformInviteRoles)[number];
export type InviteRole = PlatformInviteRole;

export const invitationFormSchema = z.object({
  email: emailSchema,
  role: z.enum(platformInviteRoles)
}).strict();

export function inviteRolesForOrganizationKind(
  kind: string | null | undefined
): readonly InviteRole[] {
  return kind === 'platform' ? platformInviteRoles : tenantInviteRoles;
}

export function isInviteRoleAllowedForOrganizationKind(
  kind: string | null | undefined,
  role: string
): role is InviteRole {
  return (inviteRolesForOrganizationKind(kind) as readonly string[]).includes(role);
}

export const invitationIdSchema = z.string().trim().regex(/^[A-Za-z0-9_-]{8,128}$/);

export function safeInvitationPath(value: string | undefined): string | null {
  if (!value || !value.startsWith('/organizations/invitations/')) {
    return null;
  }
  const invitationId = value.slice('/organizations/invitations/'.length);
  if (!invitationIdSchema.safeParse(invitationId).success || value !== `/organizations/invitations/${invitationId}`) {
    return null;
  }
  return value;
}
