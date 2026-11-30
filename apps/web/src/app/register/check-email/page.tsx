import { AuthShell } from '@/components/AuthShell';
import { devEmailOutboxEnabled } from '@blinkera/config/env';

export const dynamic = 'force-dynamic';

export default function CheckEmailPage({
  searchParams
}: {
  searchParams: Promise<{ delivery?: string }>;
}) {
  return <CheckEmailContent searchParams={searchParams} />;
}

async function CheckEmailContent({
  searchParams
}: {
  searchParams: Promise<{ delivery?: string }>;
}) {
  const params = await searchParams;
  const outbox = params.delivery === 'outbox' && devEmailOutboxEnabled(process.env);

  return (
    <AuthShell area="auth"
      title="Verify your email"
      lede="The account stays unverified until the verification link is opened. Nothing is published automatically."
    >
      {outbox ? (
        <p className="notice">
          Local email delivery is stored in the development outbox. It is not an inbox and it is disabled in production.
          {' '}<a href="/dev/email">Open the development outbox</a>.
        </p>
      ) : (
        <p className="notice">
          A verification message is created only when email delivery is configured. This environment does not show message contents here.
        </p>
      )}
      <p><a href="/login">Return to sign in</a></p>
    </AuthShell>
  );
}
