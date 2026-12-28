import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { organization } from 'better-auth/plugins';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authSchema } from '@blinkera/database/schema';
import { blinkeraOrgAc, blinkeraOrgRoles } from './organization-access';
import { googleAuthPlugin } from './google-auth';
import { createAuthRateLimiter, trustedAuthIpHeader } from './auth-rate-limit';
import { recordVerificationDelivery } from './verification-delivery';
import {
  authEmailPurposes,
  deliverAuthEmail,
  EmailDeliveryNotConfiguredError,
  loadBlinkeraLogoAttachment,
  otpEmailBody,
  otpEmailHtml,
  otpEmailSubject,
  type AuthEmailPurpose,
  type EmailDeliveryMode
} from './email-delivery';

export {
  authEmailPurposes,
  EmailDeliveryNotConfiguredError,
  type AuthEmailPurpose,
  type EmailDeliveryMode
};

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
  emailDelivery: EmailDeliveryMode;
  /** Required when emailDelivery is `resend`. */
  resendApiKey?: string | null;
  /** Optional when emailDelivery is `mailtrap` and SMTP is not set (HTTP API). */
  mailtrapApiKey?: string | null;
  /** Prefer sandbox (Email Testing) so OTPs work without a verified domain. */
  mailtrapSandbox?: boolean;
  /** Numeric sandbox inbox id from Mailtrap (API sandbox when SMTP is unset). */
  mailtrapSandboxInboxId?: number | null;
  /** Mailtrap Email Testing SMTP host (default sandbox.smtp.mailtrap.io). */
  mailtrapSmtpHost?: string | null;
  mailtrapSmtpPort?: number | null;
  mailtrapSmtpUser?: string | null;
  mailtrapSmtpPass?: string | null;
  /** Free real-inbox SMTP (Gmail App Password). Required when emailDelivery is `smtp`. */
  smtpHost?: string | null;
  smtpPort?: number | null;
  smtpUser?: string | null;
  smtpPass?: string | null;
  /** From address, e.g. `Blinkera <you@gmail.com>`. */
  emailFrom?: string | null;
  /** Public OAuth web client ID. Enables Google Identity Services sign-in when set. */
  googleClientId?: string | null;
  plugins?: BetterAuthPlugin[];
  /** Central authentication limits are enabled by default. */
  authRateLimitEnabled?: boolean;
};

function mapOtpTypeToPurpose(
  type: 'sign-in' | 'email-verification' | 'forget-password' | 'change-email'
): AuthEmailPurpose {
  if (type === 'forget-password') {
    return 'reset_password';
  }
  return 'verify_email';
}

export function createBlinkeraAuth<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(options: BlinkeraAuthOptions<TQueryResult, TFullSchema, TSchema>) {
  const invitationUrl = (invitationId: string) => (
    `${options.baseURL.replace(/\/$/, '')}/organizations/invitations/${encodeURIComponent(invitationId)}`
  );

  const deliveryOptions = {
    mode: options.emailDelivery,
    resendApiKey: options.resendApiKey,
    mailtrapApiKey: options.mailtrapApiKey,
    mailtrapSandbox: options.mailtrapSandbox,
    mailtrapSandboxInboxId: options.mailtrapSandboxInboxId,
    mailtrapSmtpHost: options.mailtrapSmtpHost,
    mailtrapSmtpPort: options.mailtrapSmtpPort,
    mailtrapSmtpUser: options.mailtrapSmtpUser,
    mailtrapSmtpPass: options.mailtrapSmtpPass,
    smtpHost: options.smtpHost,
    smtpPort: options.smtpPort,
    smtpUser: options.smtpUser,
    smtpPass: options.smtpPass,
    emailFrom: options.emailFrom
  };

  const limiter = createAuthRateLimiter({
    db: options.db,
    secret: options.secret,
    enabled: options.authRateLimitEnabled
  });
  const trustedIpHeader = trustedAuthIpHeader();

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
      // Link-based reset kept as fallback path; primary UX is email OTP.
      sendResetPassword: async ({ user: accountUser, url }) => {
        await limiter.checkEmailDelivery(accountUser.email, 'reset_password');
        await deliverAuthEmail(options.db, deliveryOptions, {
          recipient: accountUser.email,
          purpose: 'reset_password',
          link: url,
          subject: 'Reset your Blinkera password',
          body: `Use this link to reset your password (or prefer the 6-digit code flow in the app):\n${url}`
        });
      }
    },
    emailVerification: {
      // With emailOTP.overrideDefaultEmailVerification, Better Auth injects an OTP sender.
      // Do not set sendVerificationEmail here — a local handler would override the plugin.
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24
    },
    hooks: {
      before: limiter.before
    },
    advanced: {
      ipAddress: {
        ipAddressHeaders: trustedIpHeader ? [trustedIpHeader] : []
      }
    },
    rateLimit: {
      enabled: true,
      customStorage: {
        consume: limiter.consumeHttp
      },
      window: 60,
      max: 60,
      customRules: {
        '/sign-up/email': { window: 10 * 60, max: 5 },
        '/sign-in/email': { window: 10 * 60, max: 10 },
        '/request-password-reset': { window: 10 * 60, max: 5 },
        '/email-otp/send-verification-otp': { window: 60, max: 3 }
      }
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: 60 * 10,
        allowedAttempts: 5,
        storeOTP: 'hashed',
        sendVerificationOnSignUp: true,
        overrideDefaultEmailVerification: true,
        sendVerificationOTP: async ({ email, otp, type }) => {
          const purpose = mapOtpTypeToPurpose(type);
          try {
            await limiter.checkEmailDelivery(email, purpose);
            const logo = loadBlinkeraLogoAttachment();
            const result = await deliverAuthEmail(options.db, deliveryOptions, {
              recipient: email,
              purpose,
              subject: otpEmailSubject(purpose),
              body: otpEmailBody(otp, purpose),
              html: otpEmailHtml(otp, purpose, {
                appOrigin: options.baseURL,
                includeLogo: Boolean(logo),
                recipientEmail: email
              }),
              attachments: logo ? [logo] : undefined
            });
            if (type === 'email-verification') {
              recordVerificationDelivery(
                email,
                result.failed ? 'failed' : result.status === 'outbox' || result.sandbox ? 'local' : 'sent'
              );
            }
          } catch (error) {
            if (type === 'email-verification') recordVerificationDelivery(email, 'failed');
            throw error;
          }
        }
      }),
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
          await limiter.checkEmailDelivery(data.email, 'organization_invitation');
          await deliverAuthEmail(options.db, deliveryOptions, {
            recipient: data.email,
            purpose: 'organization_invitation',
            link: invitationUrl(data.id),
            subject: 'You are invited to a Blinkera organization',
            body: `Open this invitation link to join:\n${invitationUrl(data.id)}`
          });
        }
      }),
      ...(options.googleClientId
        ? [googleAuthPlugin({ db: options.db, clientId: options.googleClientId, baseURL: options.baseURL })]
        : []),
      ...(options.plugins ?? [])
    ]
  });
}
