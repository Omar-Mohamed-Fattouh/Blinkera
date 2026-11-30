import { desc } from 'drizzle-orm';
import { notFound } from 'next/navigation';
import { devEmailOutboxEnabled, parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { emailMessages } from '@blinkera/database/schema';
import { AuthShell } from '@/components/AuthShell';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function DevelopmentEmailPage() {
  if (!devEmailOutboxEnabled(process.env)) {
    notFound();
  }

  let messages: Array<{
    id: string;
    recipient: string;
    purpose: string;
    link: string;
    createdAt: Date;
  }> = [];
  let unavailable = false;

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    messages = await database
      .select({
        id: emailMessages.id,
        recipient: emailMessages.recipient,
        purpose: emailMessages.purpose,
        link: emailMessages.link,
        createdAt: emailMessages.createdAt
      })
      .from(emailMessages)
      .orderBy(desc(emailMessages.createdAt))
      .limit(20);
  } catch {
    unavailable = true;
  }

  return (
    <AuthShell area="hub"
      title="Development email outbox"
      lede="These messages were stored locally because no email provider is connected. They contain account secrets and are unavailable in production."
    >
      {unavailable ? <p className="error" role="alert">The outbox could not be loaded.</p> : null}
      {messages.length === 0 && !unavailable ? <p className="muted">No local messages have been stored.</p> : null}
      <ul className="summary-list">
        {messages.map((message) => (
          <li key={message.id}>
            <strong>{message.purpose.replaceAll('_', ' ')}</strong>
            <span> · {message.recipient}</span>
            <div><a href={message.link}>Open message link</a></div>
          </li>
        ))}
      </ul>
    </AuthShell>
  );
}
