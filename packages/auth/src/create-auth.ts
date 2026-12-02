import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { organization } from 'better-auth/plugins';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { emailMessages } from '@blinkera/database/schema';
import { authSchema } from '@blinkera/database/schema';
import { blinkeraOrgAc, blinkeraOrgRoles } from './organization-access';

export const authEmailPurposes = ['verify_email', 'reset_password', 'organization_invitation'] as const;
export type AuthEmailPurpose = (typeof authEmailPurposes)[number];

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export type BlinkeraAuthOptions<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = {
  db: Database<TQueryResult, TFullSchema, TSchema>;
  baseURL: string;
  secret: string;
  emailDelivery: 'outbox' | 'unconfigured';
  plugins?: BetterAuthPlugin[];
};

export class EmailDeliveryNotConfiguredError extends Error {
  constructor() {
    super('Email delivery is not configured.');
    this.name = 'EmailDeliveryNotConfiguredError';
  }
}

async function recordAuthEmail<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  emailDelivery: 'outbox' | 'unconfigured',
  message: { recipient: string; purpose: AuthEmailPurpose; link: string }
) {
  if (emailDelivery !== 'outbox') {
    throw new EmailDeliveryNotConfiguredError();
  }

  await db.insert(emailMessages).values({
    recipient: message.recipient,
    purpose: message.purpose,
    link: message.link
  });
}

export function createBlinkeraAuth<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(options: BlinkeraAuthOptions<TQueryResult, TFullSchema, TSchema>) {
  const invitationUrl = (invitationId: string) => (
    `${options.baseURL.replace(/\/$/, '')}/organizations/invitations/${encodeURIComponent(invitationId)}`
  );

  return betterAuth({
    appName: 'Blinkera',
    baseURL: options.baseURL,
    secret: options.secret,
    trustedOrigins: [options.baseURL],
    database: drizzleAdapter(options.db, {
      provider: 'pg',
      schema: authSchema
    }),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 30,
      sendResetPassword: async ({ user: accountUser, url }) => {
        await recordAuthEmail(options.db, options.emailDelivery, {
          recipient: accountUser.email,
          purpose: 'reset_password',
          link: url
        });
      }
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: false,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user: accountUser, url }) => {
        await recordAuthEmail(options.db, options.emailDelivery, {
          recipient: accountUser.email,
          purpose: 'verify_email',
          link: url
        });
      }
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
      customRules: {
        '/sign-up/email': { window: 10 * 60, max: 5 },
        '/sign-in/email': { window: 10 * 60, max: 10 },
        '/request-password-reset': { window: 10 * 60, max: 5 }
      }
    },
    plugins: [
      organization({
        ac: blinkeraOrgAc,
        roles: blinkeraOrgRoles,
        allowUserToCreateOrganization: (accountUser) => accountUser.emailVerified,
        creatorRole: 'owner',
        membershipLimit: 50,
        organizationLimit: 5,
        invitationExpiresIn: 60 * 60 * 24 * 7,
        disableOrganizationDeletion: true,
        requireEmailVerificationOnInvitation: true,
        sendInvitationEmail: async (data) => {
          await recordAuthEmail(options.db, options.emailDelivery, {
            recipient: data.email,
            purpose: 'organization_invitation',
            link: invitationUrl(data.id)
          });
        }
      }),
      ...(options.plugins ?? [])
    ]
  });
}
