import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { MailtrapClient } from 'mailtrap';
import nodemailer from 'nodemailer';
import { emailMessages } from '@blinkera/database/schema';

export const authEmailPurposes = ['verify_email', 'reset_password', 'organization_invitation'] as const;
export type AuthEmailPurpose = (typeof authEmailPurposes)[number];

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export type EmailDeliveryMode = 'outbox' | 'resend' | 'mailtrap' | 'smtp' | 'unconfigured';

type NodemailerSmtpConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromHeader: string;
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: AuthEmailAttachment[];
};

async function sendViaNodemailerSmtp(config: NodemailerSmtpConfig): Promise<string> {
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    // 465 = implicit TLS; 587/2525 = STARTTLS. Port 2525 is often blocked on local networks.
    secure: config.port === 465,
    requireTLS: config.port === 587 || config.port === 2525,
    auth: { user: config.user, pass: config.pass }
  });
  const info = await transporter.sendMail({
    from: config.fromHeader,
    to: config.to,
    subject: config.subject,
    text: config.text,
    ...(config.html ? { html: config.html } : {}),
    ...(config.attachments && config.attachments.length > 0
      ? {
          attachments: config.attachments.map((file) => ({
            filename: file.filename,
            content: Buffer.from(file.contentBase64, 'base64'),
            contentType: file.contentType,
            cid: file.contentId
          }))
        }
      : {})
  });
  return typeof info.messageId === 'string' ? info.messageId : 'unknown';
}

export type AuthEmailAttachment = {
  filename: string;
  contentBase64: string;
  contentId: string;
  contentType: string;
};

export type DeliverAuthEmailInput = {
  recipient: string;
  purpose: AuthEmailPurpose;
  /** Magic link when used (invitations). Empty for OTP-only messages. */
  link?: string;
  /** Plain OTP / message body shown to the user (and stored in outbox). */
  body?: string;
  /** Optional HTML for Resend. */
  html?: string;
  subject: string;
  attachments?: AuthEmailAttachment[];
};

export class EmailDeliveryNotConfiguredError extends Error {
  constructor() {
    super('Email delivery is not configured.');
    this.name = 'EmailDeliveryNotConfiguredError';
  }
}

export class EmailDeliveryFailedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EmailDeliveryFailedError';
  }
}

function buildTextBody(input: DeliverAuthEmailInput): string {
  const lines = [
    `Blinkera · ${input.purpose}`,
    ''
  ];
  if (input.body) {
    lines.push(input.body, '');
  }
  if (input.link) {
    lines.push(`Link: ${input.link}`, '');
  }
  lines.push('If you did not request this, you can ignore the message.');
  return lines.join('\n');
}

const LOGO_CONTENT_ID = 'blinkera-logo';

/** Load the brand mark for inline email embedding (CID). */
export function loadBlinkeraLogoAttachment(): AuthEmailAttachment | null {
  const candidates = [
    resolve(process.cwd(), 'public/brand/blinkera-mark.png'),
    resolve(process.cwd(), 'frontend/public/brand/blinkera-mark.png'),
    resolve(process.cwd(), '../frontend/public/brand/blinkera-mark.png')
  ];
  for (const path of candidates) {
    if (!existsSync(/* turbopackIgnore: true */ path)) {
      continue;
    }
    return {
      filename: 'blinkera-mark.png',
      contentBase64: readFileSync(/* turbopackIgnore: true */ path).toString('base64'),
      contentId: LOGO_CONTENT_ID,
      contentType: 'image/png'
    };
  }
  return null;
}

function parseFromAddress(value: string | null | undefined, fallbackEmail: string): {
  email: string;
  name?: string;
} {
  const trimmed = value?.trim() || '';
  if (!trimmed) {
    return { email: fallbackEmail, name: 'Blinkera' };
  }
  const match = trimmed.match(/^(.+?)\s*<([^>]+)>$/);
  if (match?.[1] && match[2]) {
    return {
      name: match[1].replace(/^["']|["']$/g, '').trim() || 'Blinkera',
      email: match[2].trim()
    };
  }
  if (trimmed.includes('@')) {
    return { email: trimmed };
  }
  return { email: fallbackEmail, name: 'Blinkera' };
}

/**
 * Deliver auth email via Gmail SMTP, Mailtrap, Resend, or local outbox.
 * Never fabricates successful remote delivery without a provider response.
 */
export async function deliverAuthEmail<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  options: {
    mode: EmailDeliveryMode;
    resendApiKey?: string | null;
    mailtrapApiKey?: string | null;
    mailtrapSandbox?: boolean;
    mailtrapSandboxInboxId?: number | null;
    mailtrapSmtpHost?: string | null;
    mailtrapSmtpPort?: number | null;
    mailtrapSmtpUser?: string | null;
    mailtrapSmtpPass?: string | null;
    smtpHost?: string | null;
    smtpPort?: number | null;
    smtpUser?: string | null;
    smtpPass?: string | null;
    emailFrom?: string | null;
  },
  message: DeliverAuthEmailInput
): Promise<{ status: 'outbox' | 'resend' | 'mailtrap' | 'smtp'; failed?: boolean; sandbox?: boolean }> {
  if (options.mode === 'unconfigured') {
    throw new EmailDeliveryNotConfiguredError();
  }

  const link = message.link?.trim() || '';
  const body = message.body?.trim() || buildTextBody(message);
  const html = message.html?.trim() || undefined;

  const recipientDomain = message.recipient.trim().toLowerCase().split('@').pop() ?? '';
  const reservedRecipient = recipientDomain === 'example.com' || recipientDomain.endsWith('.example.com');
  if (options.mode === 'outbox' || reservedRecipient) {
    await db.insert(emailMessages).values({
      recipient: message.recipient,
      purpose: message.purpose,
      link: link || `otp:${message.purpose}`,
      body
    });
    return { status: 'outbox' };
  }

  if (options.mode === 'smtp') {
    const smtpUser = options.smtpUser?.trim();
    const smtpPass = options.smtpPass?.trim();
    if (!smtpUser || !smtpPass) {
      throw new EmailDeliveryNotConfiguredError();
    }
    const from = parseFromAddress(options.emailFrom, smtpUser);
    const fromHeader = from.name ? `${from.name} <${from.email}>` : from.email;
    const smtpPort = options.smtpPort && Number.isFinite(options.smtpPort) ? options.smtpPort : 587;
    try {
      const messageId = await sendViaNodemailerSmtp({
        host: options.smtpHost?.trim() || 'smtp.gmail.com',
        port: smtpPort,
        user: smtpUser,
        pass: smtpPass,
        fromHeader,
        to: message.recipient,
        subject: message.subject,
        text: body,
        html,
        attachments: message.attachments
      });
      await db.insert(emailMessages).values({
        recipient: message.recipient,
        purpose: message.purpose,
        link: link || `otp:${message.purpose}`,
        body: `[smtp:${messageId}] ${body}`
      });
      return { status: 'smtp' };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      if (process.env.NODE_ENV !== 'production') {
        await db.insert(emailMessages).values({
          recipient: message.recipient,
          purpose: message.purpose,
          link: link || `otp:${message.purpose}`,
          body: `[smtp-fallback] ${detail}\n\n${body}`
        });
        return { status: 'outbox', failed: true };
      }
      throw new EmailDeliveryFailedError(`SMTP email failed: ${detail.slice(0, 200)}`);
    }
  }

  if (options.mode === 'mailtrap') {
    const smtpUser = options.mailtrapSmtpUser?.trim();
    const smtpPass = options.mailtrapSmtpPass?.trim();
    const useSandbox = options.mailtrapSandbox !== false;

    // Prefer SMTP when configured — Email Testing inbox credentials need no API token/inbox id.
    if (smtpUser && smtpPass) {
      const from = parseFromAddress(
        options.emailFrom,
        useSandbox ? 'noreply@blinkera.test' : 'noreply@blinkera.com'
      );
      const fromHeader = from.name ? `${from.name} <${from.email}>` : from.email;
      const smtpPort = options.mailtrapSmtpPort && Number.isFinite(options.mailtrapSmtpPort)
        ? options.mailtrapSmtpPort
        : 587;
      try {
        const messageId = await sendViaNodemailerSmtp({
          host: options.mailtrapSmtpHost?.trim() || 'sandbox.smtp.mailtrap.io',
          port: smtpPort,
          user: smtpUser,
          pass: smtpPass,
          fromHeader,
          to: message.recipient,
          subject: message.subject,
          text: body,
          html,
          attachments: message.attachments
        });
        await db.insert(emailMessages).values({
          recipient: message.recipient,
          purpose: message.purpose,
          link: link || `otp:${message.purpose}`,
          body: `[mailtrap-smtp:${messageId}] ${body}`
        });
        return { status: 'mailtrap', sandbox: useSandbox };
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        if (process.env.NODE_ENV !== 'production') {
          await db.insert(emailMessages).values({
            recipient: message.recipient,
            purpose: message.purpose,
            link: link || `otp:${message.purpose}`,
            body: `[mailtrap-smtp-fallback] ${detail}\n\n${body}`
          });
          return { status: 'outbox', failed: true };
        }
        throw new EmailDeliveryFailedError(`Mailtrap SMTP failed: ${detail.slice(0, 200)}`);
      }
    }

    const token = options.mailtrapApiKey?.trim();
    if (!token) {
      throw new EmailDeliveryNotConfiguredError();
    }
    const sandboxId = options.mailtrapSandboxInboxId ?? undefined;
    if (useSandbox && (sandboxId == null || !Number.isFinite(sandboxId))) {
      throw new EmailDeliveryFailedError(
        'Mailtrap sandbox requires MAILTRAP_SANDBOX_INBOX_ID (numeric inbox id from Mailtrap).'
      );
    }

    const from = parseFromAddress(
      options.emailFrom,
      useSandbox ? 'noreply@blinkera.test' : 'noreply@blinkera.com'
    );
    const client = new MailtrapClient({
      token,
      sandbox: useSandbox,
      ...(useSandbox && sandboxId != null ? { sandboxId } : {})
    });

    try {
      const result = await client.send({
        from,
        to: [{ email: message.recipient }],
        subject: message.subject,
        text: body,
        ...(html ? { html } : {}),
        ...(message.attachments && message.attachments.length > 0
          ? {
              attachments: message.attachments.map((file) => ({
                filename: file.filename,
                content: file.contentBase64,
                type: file.contentType,
                disposition: 'inline' as const,
                content_id: file.contentId
              }))
            }
          : {})
      });
      const messageId = Array.isArray(result?.message_ids) && typeof result.message_ids[0] === 'string'
        ? result.message_ids[0]
        : 'unknown';
      await db.insert(emailMessages).values({
        recipient: message.recipient,
        purpose: message.purpose,
        link: link || `otp:${message.purpose}`,
        body: `[mailtrap${useSandbox ? '-sandbox' : ''}:${messageId}] ${body}`
      });
      return { status: 'mailtrap', sandbox: useSandbox };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      if (process.env.NODE_ENV !== 'production') {
        await db.insert(emailMessages).values({
          recipient: message.recipient,
          purpose: message.purpose,
          link: link || `otp:${message.purpose}`,
          body: `[mailtrap-fallback] ${detail}\n\n${body}`
        });
        return { status: 'outbox', failed: true };
      }
      throw new EmailDeliveryFailedError(`Mailtrap email failed: ${detail.slice(0, 200)}`);
    }
  }

  const apiKey = options.resendApiKey?.trim();
  const from = options.emailFrom?.trim() || 'Blinkera <onboarding@resend.dev>';
  if (!apiKey) {
    throw new EmailDeliveryNotConfiguredError();
  }

  const attachments = (message.attachments ?? []).map((file) => ({
    filename: file.filename,
    content: file.contentBase64,
    content_id: file.contentId,
    content_type: file.contentType
  }));

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from,
      to: [message.recipient],
      subject: message.subject,
      text: body,
      ...(html ? { html } : {}),
      ...(attachments.length > 0 ? { attachments } : {})
    })
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    const failure = `Resend email failed (HTTP ${response.status})${detail ? `: ${detail.slice(0, 200)}` : ''}`;
    // Local/dev: keep verification usable when Resend is still in test-mode
    // (only the Resend account owner inbox is allowed). Never pretend remote
    // delivery succeeded — store the OTP in the outbox for the check-email UI.
    if (process.env.NODE_ENV !== 'production') {
      await db.insert(emailMessages).values({
        recipient: message.recipient,
        purpose: message.purpose,
        link: link || `otp:${message.purpose}`,
        body: `[resend-fallback] ${failure}\n\n${body}`
      });
      return { status: 'outbox', failed: true };
    }
    throw new EmailDeliveryFailedError(failure);
  }

  const providerId = await response
    .json()
    .then((payload: unknown) => {
      if (payload && typeof payload === 'object' && 'id' in payload && typeof payload.id === 'string') {
        return payload.id;
      }
      return 'unknown';
    })
    .catch(() => 'unknown');

  await db.insert(emailMessages).values({
    recipient: message.recipient,
    purpose: message.purpose,
    link: link || `otp:${message.purpose}`,
    body: `[resend:${providerId}] ${body}`
  });

  return { status: 'resend' };
}

export function otpEmailSubject(purpose: AuthEmailPurpose): string {
  if (purpose === 'verify_email') {
    return 'Your Blinkera verification code';
  }
  if (purpose === 'reset_password') {
    return 'Your Blinkera password reset code';
  }
  return 'Blinkera invitation';
}

export function otpEmailBody(otp: string, purpose: AuthEmailPurpose, recipientName?: string): string {
  const hello = recipientName?.trim() ? `Hi ${recipientName.trim()},` : 'Hi,';
  if (purpose === 'verify_email') {
    return `${hello}\n\nYour verification code is:\n\n${otp}\n\nThis code expires in 10 minutes. If you didn't request a verification code, you can ignore this message.\n\nThank you,\nThe Blinkera team`;
  }
  if (purpose === 'reset_password') {
    return `${hello}\n\nYour password reset code is:\n\n${otp}\n\nThis code expires in 10 minutes. If you didn't request a password reset, you can ignore this message.\n\nThank you,\nThe Blinkera team`;
  }
  return `Code: ${otp}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function greetingName(recipientName?: string, recipientEmail?: string): string {
  const named = recipientName?.trim();
  if (named) {
    return named;
  }
  const local = recipientEmail?.split('@')[0]?.trim();
  if (!local) {
    return '';
  }
  return local
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/**
 * Meta-style verification email: light gray canvas, white card, logo + product label,
 * plain black typography, gray code panel. Phrasing is intentionally plain so Gmail
 * can surface its native "Copy code" chip.
 */
export function otpEmailHtml(
  otp: string,
  purpose: AuthEmailPurpose,
  options?: {
    appOrigin?: string;
    includeLogo?: boolean;
    recipientName?: string;
    recipientEmail?: string;
  }
): string {
  const productLabel = purpose === 'reset_password' ? 'Account security' : 'Account';
  const headline = purpose === 'reset_password'
    ? 'Your Blinkera password reset code'
    : 'Your Blinkera verification code';
  const codeLabel = purpose === 'reset_password'
    ? 'Your password reset code is:'
    : 'Your verification code is:';
  const name = greetingName(options?.recipientName, options?.recipientEmail);
  const hello = name ? `Hi ${escapeHtml(name)},` : 'Hi,';
  const spacedCode = otp.split('').join('&nbsp;&nbsp;');
  const logoBlock = options?.includeLogo !== false
    ? `<img src="cid:${LOGO_CONTENT_ID}" width="36" height="36" alt="Blinkera" style="display:block;width:36px;height:36px;border:0;" />`
    : `<div style="width:36px;height:36px;border-radius:8px;background:#0f5c4c;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:700;line-height:36px;text-align:center;">B</div>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${escapeHtml(headline)}</title>
</head>
<body style="margin:0;padding:0;background:#f2f3f5;font-family:Arial,Helvetica,sans-serif;color:#1c1e21;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f2f3f5;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;">
          <tr>
            <td style="padding:0 4px 14px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td align="left" valign="middle">${logoBlock}</td>
                  <td align="right" valign="middle" style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#1c1e21;">${escapeHtml(productLabel)}</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="background:#ffffff;border-radius:8px;padding:28px 28px 24px;">
              <h1 style="margin:0 0 18px;font-family:Arial,Helvetica,sans-serif;font-size:20px;line-height:1.35;font-weight:700;color:#1c1e21;">${escapeHtml(headline)}</h1>
              <p style="margin:0 0 8px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1c1e21;">${hello}</p>
              <p style="margin:0 0 16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1c1e21;">${escapeHtml(codeLabel)}</p>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 18px;">
                <tr>
                  <td align="center" style="background:#f2f3f5;border-radius:8px;padding:18px 12px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:28px;font-weight:700;letter-spacing:0.12em;color:#1c1e21;">
                    ${spacedCode}
                  </td>
                </tr>
              </table>
              <!-- Keep a plain machine-readable line for Gmail's Copy code chip -->
              <p style="margin:0;font-size:1px;line-height:1px;color:#ffffff;max-height:0;overflow:hidden;opacity:0;">
                Your verification code is: ${escapeHtml(otp)}
              </p>
              <p style="margin:0 0 18px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#65676b;">This code expires in 10 minutes. If you didn't request a verification code, you can ignore this message.</p>
              <p style="margin:0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1c1e21;">Thank you,<br />The Blinkera team</p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 8px 0;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.45;color:#8a8d91;text-align:center;">
              Blinkera · Managed B2B marketplace
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
