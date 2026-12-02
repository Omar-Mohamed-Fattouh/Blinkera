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
    if (kind === 'customer' || kind === 'provider') {
      return `/organizations/new?kind=${kind}`;
    }
    return null;
  }

  const allowed = [
    '/account',
    '/join',
    '/ops',
    '/projects',
    '/projects/new',
    '/recommendations',
    '/negotiations',
    '/agreements',
    '/opportunities',
    '/proposals',
    '/provider',
    '/admin',
    '/admin/opportunities',
    '/admin/proposals',
    '/admin/commerce',
    '/blinkera-ceo'
  ];
  if (allowed.includes(pathname) && !search) {
    return pathname;
  }
  return null;
}

export function safePostAuthPath(value: string | undefined): string | null {
  return safeInvitationPath(value) ?? safeWorkspacePath(value);
}

export const invitationFormSchema = z.object({
  email: emailSchema,
  role: z.enum(['admin', 'member'])
}).strict();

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
